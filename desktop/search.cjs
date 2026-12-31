const { decodeHtml } = require("./profiles.cjs");
const publicURL = (s) => {
  try {
    const u = new URL(s);
    return ["http:", "https:"].includes(u.protocol) &&
      !u.username &&
      !u.password
      ? u.href
      : "";
  } catch {
    return "";
  }
};
const rnf = "https://rscf.ru/contests/?status=acceptance",
  ministry = require("./ministry.cjs").catalog,
  fund = "https://fasie.ru/press/fund/",
  msu = "https://lomonosov-msu.ru/rus/event/search";
const {
  grantSources,
  searchGroups,
  fitsResearchAudience,
  matchEventTopics,
  collectEvents,
} = require("./catalog.cjs");
const formats = {
  Конференции: "Конференция",
  Симпозиумы: "Симпозиум",
  Конгрессы: "Конгресс",
  Семинары: "Семинар",
  Практикумы: "Практикум",
  "Научные школы": "Научная школа",
  Форумы: "Форум",
  "Мероприятия-спутники": "Мероприятие-спутник",
};
function windows(input) {
  const a = Date.parse(input.from),
    b = Date.parse(input.to);
  if (input.group !== "events" || !Number.isFinite(a + b) || b < a) return [{}];
  const days = (b - a) / 86400000 + 1,
    parts = Math.min(40, Math.ceil(days / 93));
  const iso = (d) => new Date(a + d * 86400000).toISOString().slice(0, 10);
  return Array.from({ length: parts }, (_, i) => ({
    from: iso(Math.floor((days * i) / parts)),
    to: iso(Math.floor((days * (i + 1)) / parts) - 1),
  }));
}
const localDate = (d) => d?.split("-").reverse().join(".") || "";
function annualJobs(input) {
  const grouped = new Map();
  for (const job of plan(input)) {
    const yr = Number(job.from?.slice(0, 4)),
      end = Number(job.to?.slice(0, 4));
    if (!yr || !end) return plan(input);
    for (let year = yr; year <= end; year++) {
      const k = job.code + year;
      if (!grouped.has(k))
        grouped.set(k, {
          ...job,
          from: input.from > year + "-01-01" ? input.from : year + "-01-01",
          to: input.to < year + "-12-31" ? input.to : year + "-12-31",
          name: job.country + " · " + year,
          urls: [],
        });
    }
  }
  return [...grouped.values()];
}
const groups = {
  funds: [
    ...grantSources.map((g) => [
      g.label,
      g.label + " · " + g.agency + " " + g.sites.join(" "),
      g.id === "rscf"
        ? [rnf]
        : g.id === "ministry"
          ? [ministry]
          : g.id === "innovation"
            ? [fund]
            : [],
      g.sites,
    ]),
    [
      "Региональные программы",
      "Фонды и университеты региона, местные министерства науки, научные и отраслевые программы",
      [],
    ],
  ],
  events: [],
  mobility: [
    [
      "Научная мобильность",
      searchGroups("Стажировка", "RU")[0] +
        " ИТМО intern.itmo.ru, ОИЯИ uc.jinr.ru",
      [],
    ],
  ],
};
const { isStudent } = require("./audience.cjs");
function plan(input) {
  const countries = [
    ...new Set(input.countries?.length ? input.countries : ["RU"]),
  ].sort(
    (a, b) =>
      ["RU", "CN", "VN"].concat(input.countries || []).indexOf(a) -
      ["RU", "CN", "VN"].concat(input.countries || []).indexOf(b),
  );
  const labels = new Intl.DisplayNames("ru", { type: "region" });
  const list = countries.flatMap((code) => {
    const country = labels.of(code);
    const selected =
      input.group === "funds" &&
      (input.type === "Студенческие конкурсы" || isStudent(input.audience));
    const international = {
      funds:
        "Национальные фонды исследований, университетские гранты и программы сотрудничества",
      events:
        "Научные конференции, университеты, академии, IEEE, международные общества",
      mobility:
        "Программы visiting researcher, лаборатории университетов, школы и стажировки",
    };
    const hints = {
      KZ: "satbayev.university, farabi.university, nu.edu.kz, КазНУ и НАН Казахстана",
      UZ: "tstu.uz, nuu.uz, Ташкентский университет ирригации, Академия наук Узбекистана",
      BY: "bsu.by, Академия наук Беларуси",
      TH: "chula.ac.th, ait.ac.th, GISTDA, ACRS",
      IN: "iitm.ac.in, IIT, ISRO, индийские отделения IEEE",
      ID: "itb.ac.id, ugm.ac.id, BRIN",
      CN: "NSFC, CAS, universities, Wuhan University, Tsinghua, 中国科学院, 学术会议",
      VN: "NAFOSTED, VAST, университеты Вьетнама",
      AM: "университеты и институты НАН Армении",
      KG: "ЦАИИЗ",
      MN: "Академия наук Монголии",
    };
    const jobs =
      code === "RU"
        ? [...groups[input.group]]
        : [
            [
              country,
              international[input.group] + ". " + (hints[code] || ""),
              [],
            ],
          ];
    if (selected && code === "RU") {
      if (input.type === "Студенческие конкурсы") jobs.length = 0;
      jobs.push([
        "Студенческие программы",
        "Студенческий стартап, УМНИК, Твой Ход, Росмолодёжь.Гранты, Я — профессионал, Фонд Потанина, конкурсы вузов и регионов.",
        [fund],
      ]);
    }
    if (input.group === "events") {
      const format = formats[input.type] || "Все форматы";
      jobs.length = 0;
      for (const range of windows(input)) {
        const finder =
          msu +
          "?" +
          new URLSearchParams({
            "sp_event_event_search[eventStartDate]": localDate(range.from),
            "sp_event_event_search[eventEndDate]": localDate(range.to),
          });
        const guide =
          (input.ieee
            ? "В приоритете мероприятия IEEE и условия размещения в IEEE Xplore. "
            : "") +
          searchGroups(format, code).join(" ") +
          " " +
          (hints[code] || "") +
          (code === "RU"
            ? " Проверь IEEE Russia, IEEE Siberia, IEEE Russia North West, страницы ЛЭТИ и МЭИ и профильные факультеты МГУ, СПбГУ и календари институтов РАН."
            : "");
        jobs.push([
          country +
            (range.from
              ? " · " + localDate(range.from) + " – " + localDate(range.to)
              : ""),
          guide +
            " Используй отдельные запросы по университетам, научным обществам и PDF. Перейди от анонса к странице выпуска, проверь разделы регистрации и сборника. Сохрани прямые ссылки на сайт и письмо. Варианты запросов: " +
            require("./discover.cjs")
              .queries({ code, ...range }, input)
              .slice(0, 4)
              .join(" | "),
          code === "RU" ? [finder] : [],
          [],
          range,
        ]);
      }
    }
    return jobs.map(([name, guide, urls, sites = [], range = {}]) => ({
      ...range,
      sites,
      format: formats[input.type],
      name,
      guide,
      urls,
      code,
      country,
    }));
  });
  if (input.group === "funds")
    list.sort((a, b) => Number(b.name === "РНФ") - Number(a.name === "РНФ"));
  return input.group === "events"
    ? list.sort((a, b) => (a.from || "").localeCompare(b.from || ""))
    : list;
}
async function page(url, signal) {
  const r = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(14000)]),
  });
  if (!r.ok) throw Error("Источник недоступен");
  if (new URL(url).hostname === "smartindustrycon.ru" && r.arrayBuffer) {
    const bytes = await r.arrayBuffer();
    const raw = new TextDecoder().decode(bytes);
    return (
      raw.includes("�") ? new TextDecoder("windows-1251").decode(bytes) : raw
    ).slice(0, 2000000);
  }
  return (await r.text()).slice(0, 2000000);
}
function candidateURL(url, query = "") {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/\.$/, "");
    if (
      /(^|\.)(bing\.com|alice\.yandex\.ru|alisa\.yandex\.ru|google\.com|ya\.ru|zhihu\.com|quora\.com|tripadvisor\.[a-z.]+|reddit\.com|pinterest\.com|baidu\.com|youtube\.com|facebook\.com|instagram\.com|wikipedia\.org)$/i.test(
        host,
      )
    )
      return false;
    const site = query.match(/(?:^|\s)site:([a-z0-9.-]+)/i)?.[1]?.toLowerCase();
    return !site || host === site || host.endsWith("." + site);
  } catch {
    return false;
  }
}
async function rss(query, signal) {
  const u = new URL("https://www.bing.com/search");
  u.search = new URLSearchParams({
    format: "rss",
    setlang: "ru",
    mkt: "ru-RU",
    q: query,
  });
  const xml = await page(u, signal);
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)]
    .map(([, s]) => {
      const field = (key) =>
        decodeHtml(
          s.match(
            new RegExp("<" + key + ">([\\s\\S]*?)</" + key + ">", "i"),
          )?.[1] || "",
        );
      return {
        title: field("title"),
        url: publicURL(field("link")),
        summary: field("description").slice(0, 460),
      };
    })
    .filter((x) => x.url && x.title && candidateURL(x.url, query));
}
function direct(url, html) {
  const rows = [];
  function add(href, t, s) {
    if (!href || !t) return;
    const link = new URL(href, url);
    if (link.origin !== new URL(url).origin) return;
    const title = decodeHtml(t);
    if (/для школьников|школьных СМИ|для учащихся школ/i.test(title)) return;
    rows.push({ title, url: link.href, summary: decodeHtml(s).slice(0, 490) });
  }
  if (url.startsWith(msu)) {
    for (const [, s] of html.matchAll(
      /<article class="event-card"[^>]*>([\s\S]*?)<\/article>/g,
    )) {
      const m = s.match(
        /<a class="event-card__link[^"]*" href="([^"]+)">([\s\S]*?)<\/a>/,
      );
      if (m) add(m[1], m[2], s.slice(s.indexOf("</h2>")));
    }
  } else if (url.startsWith("https://rscf.ru/contests/")) {
    for (const s of html.split('class="contest-name">').slice(2)) {
      const href = s.match(/href="([^"]+\.pdf)"/i)?.[1];
      add(
        href,
        s.split("</div>")[0],
        "РНФ " +
          s
            .split('<div class="contest-status"')[0]
            .split("</div>")
            .slice(1)
            .join(" "),
      );
    }
  } else {
    for (const [, href, s] of html.matchAll(
      /<a href="(\/(?:press\/fund\/|grants\/grants\/\?ELEMENT_ID=)[^"]+)"[^>]*>([\s\S]*?)<\/a>/g,
    )) {
      const t = s.match(/<h[345][^>]*>([\s\S]*?)<\/h[345]>/)?.[1];
      if (t && !/итоги|победител/i.test(t)) add(href, t, s);
    }
  }
  return rows;
}
// Avoid filling the Android network queue with simultaneous requests to one host.
async function queryPool(queries, signal) {
  const results = new Array(queries.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (next < queries.length && !signal.aborted) {
        const i = next++;
        try {
          results[i] = await rss(queries[i], signal);
        } catch {
          results[i] = null;
        }
      }
    }),
  );
  return results.filter(Boolean);
}
async function retrieve(job, input, signal, refine) {
  if (input.group === "events") {
    const { topicQueries, stream } = require("./webstream.cjs");
    const finder = require("./discover.cjs");
    const queries = topicQueries(input, job, finder.queries(job, input));
    const tasks = queries.map((q) => () => rss(q, signal));
    const directories = finder.directories(job, input, page, signal);
    // Handlers must be attached immediately even while another source is being read.
    const lists = directories.map((p) => p.catch(() => null));
    const indexes = lists.map((p) => async () => {
      const rows = await p;
      if (!rows) throw Error();
      return rows;
    });
    const ordered = [];
    while (indexes.length || tasks.length) {
      if (indexes.length) ordered.push(indexes.shift());
      if (tasks.length) ordered.push(tasks.shift());
    }
    return (async function* () {
      const seen = new Set(),
        pages = new Set();
      yield* stream(
        job,
        input,
        signal,
        ordered,
        undefined,
        candidateURL,
        seen,
        pages,
      );
      if (refine && !signal.aborted) {
        const more = await refine();
        if (more.length)
          yield* stream(
            job,
            input,
            signal,
            more.map((q) => () => rss(q, signal)),
            undefined,
            candidateURL,
            seen,
            pages,
          );
      }
    })();
  }
  const query = [
    input.type || input.раздел,
    job.country,
    input.q || input.topics?.join(" OR "),
    input.to?.slice(0, 4),
  ]
    .filter(Boolean)
    .join(" ");
  const queries = [
    query + " site:" + job.code.toLowerCase(),
    query + " " + job.guide.split(/[,.]/)[0],
  ];
  if (job.code === "RU" && input.group === "funds")
    queries.push(
      ...(job.sites.length
        ? job.sites.map((s) => new URL(s).hostname)
        : job.name === "ФСИ"
          ? ["президентскиегранты.рф", "grant.rgo.ru", "fasie.ru"]
          : job.name === "Студенческие программы"
            ? ["tvoyhod.online", "rosmolodezh.ru", "fondpotanin.ru"]
            : ["rscf.ru", "promote.budget.gov.ru"]
      ).map(
        (d) => "site:" + d + " конкурс прием заявок " + (input.region || ""),
      ),
    );
  if (input.group === "funds") {
    const local = {
      CN: ["site:nsfc.gov.cn 国际合作 项目指南", "site:cas.cn 项目申报"],
      VN: [
        "site:nafosted.gov.vn thông báo tài trợ",
        "site:vast.gov.vn hợp tác quốc tế",
      ],
      AM: ["site:hesc.am գիտական մրցույթ"],
      KZ: ["site:gov.kz грантовое финансирование научных исследований"],
      IN: ["site:anrfonline.in call for proposals"],
      UZ: ["site:gov.uz ilmiy loyihalar tanlovi"],
    };
    const yr = input.to?.slice(0, 4) || "";
    if (job.code === "RU") {
      if (job.name === "Региональные программы")
        queries.splice(
          0,
          queries.length,
          ...[
            "конкурс грантов научные исследования",
            "министерство науки региональная поддержка ученых",
          ].map((t) => [input.region, t, yr].filter(Boolean).join(" ")),
        );
      else queries.splice(0, 2);
    } else
      queries.unshift(
        ...(
          local[job.code] || [
            "research grants call for proposals " + job.country,
          ]
        ).map((q) => q + " " + yr),
      );
  }
  if (input.group === "mobility")
    queries.splice(
      0,
      queries.length,
      ...require("./mobility.cjs").queries(job, input),
    );
  const sources = job.urls.map((u) =>
    u === rnf && input.from < new Date().toLocaleDateString("sv-SE")
      ? "https://rscf.ru/contests/"
      : u,
  );
  const [directResults, feeds] = await Promise.all([
    Promise.allSettled([
      ...require("./discover.cjs").directories(job, input, page, signal),
      ...sources.map(async (u) => direct(u, await page(u, signal))),
    ]),
    queryPool([...new Set(queries)], signal),
  ]);
  const results = directResults.concat(
    feeds.map((value) => ({ status: "fulfilled", value })),
  );
  signal.throwIfAborted();
  if (results.every((r) => r.status === "rejected"))
    throw Error("Источники недоступны. Проверьте сеть.");
  const seen = new Set(),
    words = [input.q, ...(input.topics || [])]
      .filter(Boolean)
      .flatMap((t) =>
        t
          .toLowerCase()
          .split(/\s+/)
          .map((w) => w.slice(0, 6)),
      )
      .filter((w) => w.length >= 3);
  const localTerms = (input.topics || [])
    .map((t) => require("./topicMatch.cjs").nativeTopic(t, job.code))
    .filter(Boolean);
  const score = (r) =>
    [...words, ...localTerms].filter((w) =>
      (r.title + " " + r.summary).toLowerCase().includes(w),
    ).length;
  const buckets = results.map((r) =>
    r.status === "fulfilled" ? r.value.sort((a, b) => score(b) - score(a)) : [],
  );
  const out = [];
  const count = Math.max(0, ...buckets.map((b) => b.length));
  for (let i = 0; i < count; i++)
    for (const items of buckets) {
      const x = items[i];
      if (!x || seen.has(x.url)) continue;
      seen.add(x.url);
      out.push(x);
    }
  return out;
}
function eligible(row, job, input) {
  if (input.group === "mobility")
    return (
      row.countryCode === job.code &&
      candidateURL(row.source) &&
      require("./mobility.cjs").fitsMobility(row, input) &&
      !!(
        row.start ||
        row.deadline ||
        /лаборатор|exchange|обмен|стажиров|internship/i.test(
          [row.title, row.kind].join(" "),
        )
      )
    );
  if (input.group === "events" && row.source && !candidateURL(row.source))
    return false;
  if (
    input.group === "events" &&
    input.topics?.length &&
    !matchEventTopics(row, input.topics).length &&
    !require("./participation.cjs").expanded(row, input)
  )
    return false;
  if (row.countryCode?.toUpperCase() !== job.code) return false;
  if (
    job.code === "RU" &&
    /(?:^|[,\s])(Германия|Бельгия|Италия|Франция|Польша|Финляндия|Австрия|Нидерланды|Испания|США|Великобритания)(?:$|[,\s])/iu.test(
      row.place,
    )
  )
    return false;
  if (
    !fitsResearchAudience({
      ...row,
      studentSearch: isStudent(input.audience),
    }) ||
    /школьных СМИ|для учащихся школ|iterno/i.test(row.title)
  )
    return false;
  if (
    input.group === "funds" &&
    input.audience &&
    !isStudent(input.audience) &&
    input.type !== "Студенческие конкурсы" &&
    /студенческий стартап|твой ход|только для студентов/i.test(
      row.title + " " + row.terms,
    )
  )
    return false;
  const date =
    input.group === "funds" ? row.deadline : row.start || row.deadline;
  if (!date) return false;
  return (
    (!input.from ||
      (input.group === "events" ? row.end || date : date) >= input.from) &&
    (!input.to || date <= input.to)
  );
}

const notices = "https://soil.msu.ru/nauka";
const months =
  "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(
    " ",
  );
const iso = (d, m, y) =>
  y +
  "-" +
  String(months.indexOf(m.toLowerCase()) + 1).padStart(2, "0") +
  "-" +
  d.padStart(2, "0");
function faculty(html, input) {
  const events = [];
  for (const piece of html.split(/<h2[^>]*itemprop="name"[^>]*>/i).slice(1)) {
    const link = piece.match(/href="(\/nauka\/[^"]+)".*?>\s*([^<]+)/s);
    const body = decodeHtml(piece).replace(/&ndash;/g, "–");
    const dates = body.match(
      /конференция состоится\s+(\d{1,2})(?:\s*[-–—]\s*(\d{1,2}))?\s+([а-я]+)\s+(20\d\d)\s+года в г\.\s*([А-ЯЁа-яё-]+)/i,
    );
    if (!link || !dates || !months.includes(dates[3])) continue;
    const [, first, last, month, year, city] = dates;
    const row = {
      title: decodeHtml(link[2]),
      kind: "Конференция",
      countryCode: "RU",
      start: iso(first, month, year),
      end: last ? iso(last, month, year) : "",
      city,
      place: city,
      sourceUrl: new URL(link[1], notices).href,
      evidence: body.slice(0, 1050),
      organizer: "",
    };
    // Only attribute a host when the notice expressly names the organiser.
    const host = body.match(
      /организатор(?:ом)?(?: конференции)?(?: является)?\s*[:–—-]\s*([^.;]{3,110})/i,
    );
    if (host) row.organizer = host[1];
    const due = body.match(
      /подать заявку.{0,50}до (\d{1,2}) ([а-я]+) (20\d\d)/i,
    );
    if (due) row.deadline = iso(...due.slice(1));
    row.informationLetterUrl = piece.match(
      /href="(https:\/\/soil.msu.ru\/attachments\/[^"]+\.pdf)"/i,
    )?.[1];
    row.matchedTopics = matchEventTopics(row, input.topics || []);
    if (input.topics?.length && !row.matchedTopics.length) continue;
    if (input.q && !body.toLowerCase().includes(input.q.trim().toLowerCase()))
      continue;
    if (
      !fitsResearchAudience(row) ||
      row.start > input.to ||
      (row.end || row.start) < input.from
    )
      continue;
    events.push(row);
  }
  return events;
}

function matches(row, input, body) {
  const terms = (input.topics || []).filter(Boolean);
  row.matchedTopics = matchEventTopics({ ...row, evidence: body }, terms);
  if (terms.length && !row.matchedTopics.length) return false;
  if (input.q && !body.toLowerCase().includes(input.q.trim().toLowerCase()))
    return false;
  return (
    fitsResearchAudience(row) &&
    row.start <= input.to &&
    (row.end || row.start) >= input.from
  );
}
function details(body) {
  const languages = body.match(
    /(?:официальные|рабочие) языки(?: конференции)?\s*[:–—-]\s*([^.;]{2,75})/i,
  )?.[1];
  const fees =
    /взнос за участие в конференции не предусмотрен|участие в конференции бесплатное/i.test(
      body,
    )
      ? "Бесплатно"
      : "";
  const journal = body.match(
    /отобранные[^.]{0,100}предложены для публикации в журнале «([^»]+)»/i,
  )?.[1];
  const parsed = require("./facts.cjs").facts(body);
  return {
    dates: parsed.dates,
    languages,
    attendance: parsed.attendance,
    proceedings: parsed.proceedings,
    fees: parsed.fees || fees,
    indexing: parsed.indexing,
    indexHistory: parsed.indexHistory,
    xploreStatus: parsed.xploreStatus,
    ieeeRole: parsed.ieeeRole,
    journals: journal ? "Избранные статьи · " + journal : "",
  };
}
function calendarCards(html, countries = ["RU"]) {
  const out = [];
  for (const [, card] of html.matchAll(
    /<article class="event-card"[^>]*>([\s\S]*?)<\/article>/g,
  )) {
    const get = (k) =>
      decodeHtml(card.match(new RegExp('itemprop="' + k + '">([^<]+)'))?.[1]);
    const url = card.match(/href="(\/rus\/event\/\d+\/)"/)?.[1];
    const title = decodeHtml(
      card.match(/<a class="event-card__link[^"]*"[^>]*>([\s\S]*?)<\/a>/)?.[1],
    );
    const d = decodeHtml(
      card.match(/<p class="event-card__date[^"]*">([^<]+)/)?.[1],
    )
      .toLowerCase()
      .match(
        /^(\d{1,2})(?: ([а-я]+))?(?: [–—-] (\d{1,2}))? ([а-я]+) (20\d\d)$/,
      );
    const countryCode =
      require("./catalog.cjs").eventCountryCode(get("addressCountry")) ||
      countries.find(
        (c) =>
          new Intl.DisplayNames("ru", { type: "region" }).of(c) ===
          get("addressCountry"),
      );
    if (
      !url ||
      !title ||
      !d ||
      !get("org") ||
      !countries.includes(countryCode) ||
      /олимпиад|универсиад|для школьников|отчет по|iterno/i.test(title)
    )
      continue;
    const due = decodeHtml(card.match(/event-card__regdate">([^<]+)/)?.[1])
      .toLowerCase()
      .match(/(?:до|—) (\d{1,2}) ([а-я]+) (20\d\d)/);
    const [, first, m, last, month, year] = d;
    out.push({
      title,
      sourceUrl: new URL(url, msu).href,
      organizer: get("org"),
      city: get("addressLocality"),
      countryCode,
      start: iso(first, m || month, year),
      end: last ? iso(last, month, year) : "",
      deadline: due ? iso(...due.slice(1)) : "",
      deadlineLabel: "Регистрация",
    });
  }
  return out;
}
function conferencePage(row, html, input) {
  const text = decodeHtml(html).slice(0, 80000);
  const header = text.split("Меню мероприятия")[0];
  const kind = header.match(
    /конференци|симпозиум|форум|конгресс|семинар|научная школа|практикум/i,
  )?.[0];
  if (
    !kind ||
    /олимпиад|школьн(?:иков|ая конференция)|универсиад/i.test(header)
  )
    return;
  const body = text.split("О мероприятии").pop().split("Списки Поданные")[0];
  row = {
    ...row,
    kind: /конференци/i.test(kind) ? "Конференция" : kind,
    evidence: body.slice(0, 450),
    ...details(body),
    extraLinks: require("./facts.cjs").materials(html, row.sourceUrl),
  };
  if (matches(row, input, row.title + " " + body)) return row;
}
async function institute(input, signal) {
  const base = "https://www.agrophys.ru/";
  const html = await page(base, signal);
  const links = [
    ...new Set(
      [
        ...html.matchAll(
          /href="((?:https:\/\/www.agrophys.ru)?\/Conference_20\d\d)"/gi,
        ),
      ].map((m) => new URL(m[1], base).href),
    ),
  ];
  const found = [];
  for (const sourceUrl of links.filter(
    (u) =>
      u.slice(-4) >= input.from.slice(0, 4) &&
      u.slice(-4) <= input.to.slice(0, 4),
  )) {
    const doc = await page(sourceUrl, signal);
    const text = decodeHtml(doc);
    const m = text.match(
      /(\d{1,2})[-–—](\d{1,2}) ([а-я]+) (20\d\d) г\., в г\. ([а-яё-]+) состоится [^"]{1,100}конференция "([^"]+)"/i,
    );
    if (!m) continue;
    const [, first, last, month, year, city, title] = m;
    const body = text.slice(m.index);
    const row = {
      title,
      city,
      sourceUrl,
      kind: "Конференция",
      countryCode: "RU",
      organizer: decodeHtml(doc.match(/<title>[^|]*\|([^<]+)<\/title>/i)?.[1]),
      start: iso(first, month, year),
      end: iso(last, month, year),
      evidence: body.slice(0, 450),
      ...details(body),
    };
    const due = body.match(
      /форм и аннотаций статей [–—-] до (\d+) ([а-я]+) (20\d\d)/i,
    );
    const paper = body.match(
      /при[её]м статей [–—-] до (\d+) ([а-я]+) (20\d\d)/i,
    );
    if (due) row.abstractDue = row.deadline = iso(...due.slice(1));
    if (paper) row.paperDue = iso(...paper.slice(1));
    const pdf = [...doc.matchAll(/href="(\/[^"]*Infoletter[^"]+\.pdf)"/gi)].at(
      -1,
    )?.[1];
    if (pdf) row.informationLetterUrl = new URL(pdf, base).href;
    if (matches(row, input, body)) found.push(row);
  }
  return found;
}
// The calendar loads another page until no new card IDs are returned.
// Use raw IDs: an entire page may be outside the chosen countries or topics.
async function calendarPages(base, input, signal, read, accept) {
  const ids = new Set();
  for (let n = 1; ; n++) {
    signal.throwIfAborted();
    const url = new URL(base);
    if (n > 1) url.searchParams.set("page", n);
    let html;
    try {
      html = await read(url.href, signal);
    } catch {
      signal.throwIfAborted();
      try {
        html = await read(url.href, signal);
      } catch {
        signal.throwIfAborted();
        return false;
      }
    }
    const before = ids.size;
    for (const match of html.matchAll(
      /<article class="event-card"[^>]*>[\s\S]*?href="\/rus\/event\/(\d+)\/"/g,
    ))
      ids.add(match[1]);
    if (ids.size === before) return true;
    const cards = calendarCards(html, input.countries);
    for (const card of cards) {
      signal.throwIfAborted();
      await accept(card);
    }
  }
}
async function supplements(input, signal, emit = () => {}, missed = []) {
  if (input.group === "mobility")
    return require("./mobility.cjs").discover(
      input,
      signal,
      page,
      emit,
      missed,
    );
  if (input.group === "funds")
    return require("./funds.cjs").fundCalls(
      input,
      signal,
      page,
      direct,
      emit,
      missed,
      require("./facts.cjs").inspect,
    );
  if (input.group !== "events" || !input.countries?.length) return [];
  const jobs = plan({ ...input, countries: ["RU"] });
  const acc = [];
  const accept = (rows) => {
    if (signal.aborted) return;
    const format = formats[input.type];
    const batch = rows.filter(
      (r) =>
        r &&
        (!format || r.kind === format) &&
        (!input.topics?.length ||
          matchEventTopics(r, input.topics).length ||
          require("./participation.cjs").expanded(r, input)),
    );
    if (batch.length) {
      acc.push(...batch);
      emit(batch);
    }
  };
  const seen = new Set();
  const ieee = require("./ieee.cjs").scan(input, signal, page, accept, missed);
  const abroad = require("./international.cjs").international(
    input,
    signal,
    page,
    accept,
  );
  const venues = require("./venues.cjs");
  const calls = require("./calls.cjs").calls(
    input,
    signal,
    page,
    accept,
    missed,
  );
  const reviews = venues.openReview(input, signal, page, accept).catch(() => {
    if (!signal.aborted) missed.push("OpenReview");
  });
  const sources = input.countries.includes("RU")
    ? [
        async () => {
          const rows = venues.university(await page(venues.spbu, signal));
          accept(rows.filter((r) => r.kind && venues.relevant(r, input)));
        },
        async () => accept(faculty(await page(notices, signal), input)),
        async () => accept(await institute(input, signal)),
      ]
    : [];
  sources.push(async () =>
    require("./directory.cjs")
      .scan(input, signal, page, accept)
      .catch(() => {
        if (!signal.aborted) missed.push("Конференции.ru");
      }),
  );
  for (const job of jobs) {
    sources.push(async () => {
      const completed = await calendarPages(
        job.urls[0],
        input,
        signal,
        page,
        async (card) => {
          if (seen.has(card.sourceUrl)) return;
          seen.add(card.sourceUrl);
          const doc = await page(card.sourceUrl, signal).catch(() => "");
          if (!doc) {
            if (!missed.includes("Ломоносов")) missed.push("Ломоносов");
            return;
          }
          const row = conferencePage(card, doc, input);
          if (row)
            accept(
              collectEvents([row], {
                from: input.from,
                through: input.to,
                countries: input.countries,
                kind: job.format || "Все форматы",
              }),
            );
        },
      );
      if (!completed && !missed.includes("Ломоносов")) missed.push("Ломоносов");
    });
  }
  const workers = Array.from({ length: 3 }, async () => {
    while (sources.length && !signal.aborted) {
      await sources
        .shift()()
        .catch(() => {});
    }
  });
  await Promise.all([...workers, ieee, abroad, reviews, calls]);
  signal.throwIfAborted();
  return acc;
}
module.exports = {
  page,
  rss,
  plan,
  annualJobs,
  retrieve,
  direct,
  eligible,
  msu,
  rnf,
  faculty,
  supplements,
  calendarCards,
  candidateURL,
  calendarPages,
  conferencePage,
  institute,
};
