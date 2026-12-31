// The directory contains entry points only. Each edition needs fresh date and location evidence.
const { schedule } = require("./dates.cjs");
const { decodeHtml } = require("./profiles.cjs");
const { forVisitors, visitKind, visitTypes } = require("./eventPurpose.cjs");
const { completed } = require("./webstream.cjs");
const sites = [
  [
    "https://agravia.org/",
    "AGRAVIA",
    "Выставка",
    "Москва",
    "Агропромышленность, производство и переработка",
    "/program",
    "/visitors",
  ],
  [
    "https://iagri-expo.com/",
    "iAgri",
    "Выставка",
    "Москва",
    "Технологии и инновации в АПК",
    "/program",
  ],
  [
    "https://www.yugagro.org/",
    "ЮГАГРО",
    "Выставка",
    "Краснодар",
    "Сельское хозяйство, агротехника",
  ],
  [
    "https://biopromforum.ru/",
    "БИОПРОМ",
    "Форум",
    "Геленджик",
    "Биотехнологии, медицина и промышленность",
    "",
    "/registration",
  ],
  [
    "https://rosbio.tech/",
    "РосБиоТех",
    "Форум",
    "Москва",
    "Биотехнологии",
    "",
    "/index/registration/0-17",
  ],
  [
    "https://cdn.science-congress.com/",
    "Конгресс молодых учёных",
    "Конгресс",
    "",
    "Наука и технологии",
    "/programme/business-programme/",
  ],
  [
    "https://tibo.by/",
    "ТИБО",
    "Форум",
    "Минск",
    "Цифровые технологии и инфраструктура",
    "/programs/",
    "/visitors/ticket/",
    "BY",
  ],
].map(
  ([source, title, kind, city, theme, program, apply, countryCode = "RU"]) => ({
    source,
    title,
    kind,
    city,
    theme,
    program,
    apply,
    countryCode,
  }),
);
const companion = "https://cdn.science-congress.com/companion-events/";
const plain = (s) =>
  decodeHtml(
    s.replace(/&(?:ndash|mdash);|−/gi, "–").replace(/ё/gi, "е"),
  ).replace(/\s+/g, " ");
const norm = (s) => s.toLowerCase().replace(/ё/g, "е");
function toURL(s, base) {
  try {
    const u = new URL(s, base);
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      /^[\w.-]+\.[a-z]{2,}$/i.test(u.hostname) &&
      !/(^|\.)(localhost|internal|local)$/i.test(u.hostname)
    )
      return u.href;
  } catch {}
  return "";
}
function fromSite(site, html) {
  const text = plain(html).slice(0, 35000);
  if (!norm(text).includes(norm(site.title))) return [];
  // Select the advertised date range, not dates of registration or reports from an archive.
  const dates = [
    ...text.matchAll(/\d{1,2}\s*[-–—]\s*\d{1,2}\s+[а-я]+\s+20\d\d/gi),
  ];
  for (const m of dates) {
    const slot = schedule(m[0])[0];
    if (!slot?.end) continue;
    const evidence = text.slice(
      Math.max(0, m.index - 72),
      m.index + m[0].length + 134,
    );
    const city =
      site.city ||
      evidence.match(/Санкт-Петербург|Сириус|Сочи|Москва|Казань/i)?.[0];
    if (!city || !norm(evidence).includes(norm(city))) continue;
    const link = (path) =>
      path &&
      (html.includes('"' + path + '"') ||
        html.includes('"' + new URL(path, site.source).href + '"'))
        ? toURL(path, site.source)
        : "";
    const program = link(site.program);
    const { title, kind, theme, countryCode, source } = site;
    return [
      {
        title,
        kind,
        theme,
        countryCode,
        source,
        city,
        place: city,
        start: slot.start,
        end: slot.end,
        evidence,
        apply: link(site.apply),
        references: program ? [{ title: "Программа", url: program }] : [],
      },
    ];
  }
  return [];
}
function satellites(html) {
  const out = [];
  for (const raw of html.match(
    /<(?:article|li|tr)\b[^>]*>[\s\S]*?<\/(?:article|li|tr)>/gi,
  ) || []) {
    const text = plain(raw);
    if (text.length > 900 || !/спутник|КМУ/i.test(text)) continue;
    const slot = schedule(text)[0];
    const city = text.match(
      /(?:город(?:е)?\s+|г\.\s*|место проведения\s*[:–-]\s*)([А-ЯЁ][а-яё-]+(?:-[А-ЯЁ][а-яё]+)?)/u,
    )?.[1];
    if (!slot || !city || (!slot.end && slot.score < 8)) continue;
    out.push({
      title: "Мероприятие-спутник Конгресса молодых учёных · " + city,
      city,
      place: city,
      kind: "Спутник",
      source: companion,
      countryCode: "RU",
      start: slot.start,
      end: slot.end,
      evidence: text,
      theme: "Наука и технологии",
    });
  }
  return out;
}
// Only structured event records from the linked page qualify. The search snippet
// or year in the query alone is never sufficient evidence.
function linkedEvents(html, source, code) {
  const rows = [];
  for (const [, raw] of html.matchAll(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    let json;
    try {
      json = JSON.parse(raw);
    } catch {
      continue;
    }
    const events = [json].flat().flatMap((v) => v?.["@graph"] || v);
    for (const v of events) {
      if (
        !/Event$/.test(v?.["@type"]) ||
        /Cancelled|Postponed/.test(v.eventStatus) ||
        typeof v.name !== "string"
      )
        continue;
      const address = v.location?.address,
        country = address?.addressCountry?.name || address?.addressCountry,
        city = address?.addressLocality;
      if (
        !country ||
        !city ||
        typeof city !== "string" ||
        ![
          code,
          ...["ru", "en"].map((lang) =>
            new Intl.DisplayNames(lang, { type: "region" }).of(code),
          ),
        ].some((c) => norm(c) === norm(String(country)))
      )
        continue;
      const title = plain(v.name),
        start = String(v.startDate || "").slice(0, 10),
        end = String(v.endDate || "").slice(0, 10);
      const evidence = plain(String(v.description || "")).slice(0, 920);
      const row = {
        title,
        source,
        city,
        place: city,
        countryCode: code,
        start,
        end,
        evidence: evidence || [title, city, start].join(" · "),
      };
      if (!forVisitors(row)) continue;
      rows.push({ ...row, kind: visitKind(row) });
    }
  }
  return rows;
}
function matches(row, input) {
  if (
    !row.start ||
    row.start > input.to ||
    (row.end || row.start) < input.from ||
    !forVisitors(row)
  )
    return false;
  if (
    input.type &&
    input.type !== visitTypes[0] &&
    visitKind(row) !== input.type
  )
    return false;
  return norm(
    [
      row.title,
      /конгресс[а]? молодых уч[её]ных/i.test(row.title) ? "КМУ" : "",
      row.kind,
      row.theme,
      row.city,
      row.evidence,
    ].join(" "),
  ).includes(norm(input.q?.trim() || ""));
}
function exhibitions(html, base) {
  const crocus = base.includes("crocus-expo.ru");
  const chunks = html
    .split(
      crocus ? /<div class="list-item">/ : /<span class="a-s-date a-s-top">/,
    )
    .slice(1);
  const rows = [];
  for (const raw of chunks) {
    const h = raw.split(crocus ? "</article>" : 'class="a-s-text">')[0];
    const title = plain(
      h.match(
        crocus ? /<span>(.*?)<\/span>/i : /class="a-s-link">([^<]+)</i,
      )?.[1] || "",
    );
    const desc = plain(
      raw.match(
        crocus ? /<em>([\s\S]*?)<\/em>/i : /class="a-s-text">([\s\S]*?)<\/div>/,
      )?.[1] || "",
    ).slice(0, 320);
    const period = plain(
      crocus ? h.match(/<b>([\s\S]*?)<\/b>/)?.[1] || "" : h.split("</span>")[0],
    );
    const details = title + " " + desc;
    if (
      !title ||
      !/выставк|форум|конгресс|экспо|саммит/i.test(details) ||
      !/агр|сельск|растениевод|садов|овощ|ферм|виноград|молоч|пищев|продовольств|биотех|биомед|здравоохран|ветеринар|технологи|цифров|инновац|наук|промышлен|исследован|робото|медицин|беспилот|дрон|инженер|водн|ландшафт|эколог|энерг|климат|логистик|авиац|транспорт|композит|хими|безопасност|инфраструктур|электрон/i.test(
        details,
      )
    )
      continue;
    const link = h.match(
      crocus
        ? /Сайт:<\/strong>\s*<a href=["']([^"']+)/i
        : /href="([^"]+)" class="a-s-link"/i,
    )?.[1];
    if (!link) continue;
    const source = toURL(link, base);
    if (!source) continue;
    const bounds = period.split(/\s+[-–—]\s+(?=\d+\s+[а-я]+\s+20\d\d$)/i);
    const slot = schedule(period)[0];
    if (slot && crocus && bounds.length === 2) {
      const end = schedule(bounds[1])[0]?.start;
      if (!end || end < slot.start) continue;
      slot.end = end;
    }
    if (!slot) continue;
    const city = crocus ? "Москва" : "Краснодар";
    const venue = crocus ? "МВЦ «Крокус Экспо»" : "ВКК «Экспоград Юг»";
    const kind = visitKind({ title: details });
    rows.push({
      title,
      kind: kind === "Другое" ? "Выставка" : kind,
      city,
      place: city,
      venue,
      countryCode: "RU",
      start: slot.start,
      end: slot.end,
      theme: desc,
      source,
      evidence: [details, period, venue].join(" · "),
      references: [{ url: base, title: "Календарь площадки" }],
    });
  }
  return rows;
}

async function discover(input, signal, emit, { page, rss, candidateURL }) {
  const codes = [
    ...new Set(input.countries?.length ? input.countries : ["RU"]),
  ].filter((c) => /^[A-Z]{2}$/.test(c));
  const tasks = sites
    .filter(
      (s) =>
        codes.includes(s.countryCode) &&
        (!input.type || input.type === visitTypes[0] || input.type === s.kind),
    )
    .map((s) => ({
      name: s.title,
      run: async () => fromSite(s, await page(s.source, signal)),
    }));
  if (
    codes.includes("RU") &&
    (!input.type || input.type === visitTypes[0] || input.type === "Спутник")
  )
    tasks.push({
      name: "Спутники КМУ",
      run: async () => satellites(await page(companion, signal)),
    });
  if (
    codes.includes("RU") &&
    (!input.type ||
      [visitTypes[0], "Выставка", "Форум", "Конгресс", "Саммит"].includes(
        input.type,
      ))
  ) {
    const years = [
      Number(input.from.slice(0, 4)),
      Number(input.to.slice(0, 4)),
    ];
    const pages = ["https://expograd-yug.ru/events/"];
    for (let y = years[0]; y <= Math.min(years[0] + 4, years[1]); y++)
      pages.push("https://www.crocus-expo.ru/exhibition/?year=" + y);
    for (const base of pages)
      tasks.push({
        name: new URL(base).hostname,
        run: async () => exhibitions(await page(base, signal), base),
      });
  }
  const seen = new Set([...sites.map((s) => s.source), companion]);
  const queries = {
    CN: "科技论坛 博览会",
    VN: "diễn đàn triển lãm công nghệ",
    RU: "научные форумы выставки мероприятия-спутники КМУ",
    BY: "форумы промышленные выставки",
    KZ: "научный форум выставка технологий",
  };
  for (const code of codes) {
    const lang = queries[code] ? "ru" : "en";
    const place = new Intl.DisplayNames(lang, { type: "region" }).of(code);
    const word = input.q?.trim();
    const kmu = code === "RU" && /^кму$/i.test(word);
    const type = input.type === visitTypes[0] ? "" : input.type;
    const subjects = kmu
      ? [
          "Конгресс молодых учёных регистрация",
          "мероприятие-спутник Конгресса молодых учёных",
        ]
      : type
        ? [
            type +
              " " +
              (lang === "ru"
                ? "программа регистрация"
                : "programme registration"),
          ]
        : {
            RU: [
              "научный форум программа регистрация",
              "выставка технологий участники",
              "мероприятие-спутник Конгресса молодых учёных",
            ],
            CN: [
              "科技论坛 参会报名",
              "技术展览会 注册",
              "science innovation summit networking",
            ],
            VN: ["diễn đàn khoa học công nghệ đăng ký", "triển lãm công nghệ"],
            KZ: ["научный форум регистрация", "ғылыми форум көрме"],
            UZ: ["ilmiy forum texnologiyalar ko‘rgazmasi", "форум инноваций"],
          }[code] || [
            queries[code] || "innovation summit networking",
            "technology expo visitor registration",
          ];
    for (const subject of subjects) {
      const query = [
        kmu ? "" : word,
        place,
        subject,
        input.to.slice(0, 4),
      ].filter(Boolean);
      tasks.push({
        name: place,
        run: async () => {
          const links = await rss([...new Set(query)].join(" "), signal);
          const results = [];
          for (const link of links
            .filter(
              (l) =>
                toURL(l.url) &&
                candidateURL(l.url) &&
                !seen.has(code + l.url) &&
                !seen.has(l.url) &&
                forVisitors({ title: l.title }),
            )
            .slice(0, 3)) {
            signal.throwIfAborted();
            if (seen.has(code + link.url)) continue;
            seen.add(code + link.url);
            try {
              results.push(
                ...linkedEvents(await page(link.url, signal), link.url, code),
              );
            } catch {
              signal.throwIfAborted();
            }
          }
          return results;
        },
      });
    }
  }
  const missed = [];
  if (codes.includes("RU"))
    tasks.unshift({
      name: "Наука.рф",
      run: () =>
        require("./scienceNews.cjs").news(
          input,
          page,
          signal,
          (batch) => {
            const keep = batch.filter((x) => matches(x, input));
            if (keep.length) emit(keep);
          },
          missed,
        ),
    });
  for await (const { id, rows, failed } of completed(
    tasks.map((t) => t.run),
    signal,
    4,
  )) {
    if (failed && !missed.includes(tasks[id].name)) missed.push(tasks[id].name);
    const list = rows.filter((x) => matches(x, input));
    if (list.length) emit(list);
  }
  return missed;
}
module.exports = {
  exhibitions,
  discover,
  sites,
  fromSite,
  linkedEvents,
  matches,
  satellites,
};
