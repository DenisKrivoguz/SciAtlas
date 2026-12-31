const { decodeHtml } = require("./profiles.cjs");
const { fetchPage } = require("./photo.cjs");
const { execFile } = require("node:child_process");
const { existsSync } = require("node:fs");
const {
  proceedings,
  mergeProceedings,
  tariffs: categoryFees,
} = require("./proceedings.cjs");
const unique = (list) => [...new Set(list.filter(Boolean))];
function deadlines(s) {
  const out = [];
  const months =
    "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(
      " ",
    );
  for (const m of s.matchAll(
    /(?:^|[\s:])(\d{1,2}) ([а-я]+) (20\d\d)(?: г\.)?\s*[—–:-]\s*([^.;]{4,126})/giu,
  )) {
    const month = months.indexOf(m[2].toLowerCase()) + 1;
    if (!month) continue;
    const t = m[4],
      date =
        m[3] +
        "-" +
        String(month).padStart(2, "0") +
        "-" +
        m[1].padStart(2, "0");
    if (
      !Number.isFinite(Date.parse(date)) ||
      !new Date(date).toISOString().startsWith(date)
    )
      continue;
    const label = /^(извещение авторов|решение|уведомление авторов)/i.test(t)
      ? "Решение"
      : /^(оплата|уплата|внесение взнос)/i.test(t)
        ? "Оплата"
        : /^(при[её]м|подача|представление|окончание при[её]ма)/i.test(t)
          ? /после доработки|финальн/i.test(t)
            ? "Финальная версия"
            : /аннотац/i.test(t)
              ? "Аннотация"
              : /тезис/i.test(t)
                ? "Тезисы"
                : /полн.{0,12}стат/i.test(t)
                  ? "Полная статья"
                  : /заяв/i.test(t)
                    ? "Заявка"
                    : ""
          : /^(окончание|закрытие) регистрации/i.test(t)
            ? "Регистрация"
            : "";
    if (label && !out.some((d) => d.label === label && d.date === date))
      out.push({ label, date });
  }
  return out;
}
function facts(raw, url = "") {
  const s = raw
    .replace(/\s+/g, " ")
    .replace(/&(?:nbsp|ndash|mdash);/g, " ")
    .replace(/\s+/g, " ");
  const free =
    /(?:участие (?:в [^.;]{1,48} )?|стоимость участия\s*[:–—-]?\s*)бесплатн|(?:регистрационный|организационный|орг)\s*взнос(?: за участие[^.]{0,40})?\s+не (?:предусмотрен|взимается)|participation is free|no registration fee|free registration(?: for all)?(?:[.,;]|$)/i.test(
      s,
    );
  const fees = [];
  const { amount, currency } = require("./eventFees.cjs");
  const feePhrase = String.raw`(?:организационн(?:ый|ого) взнос[а]?|орг\.?\s*взнос|регистрационный взнос|стоимость участия|registration fee|conference fee)\s*([^.;:]{0,80}?)\s*(?:[:–—=-]|составляет|в размере)?\s*`;
  const registration = new RegExp(
    feePhrase +
      "(" +
      amount +
      "\\s*" +
      currency +
      "(?!\\p{L})|" +
      currency +
      "\\s*" +
      amount +
      "(?![\\d]|[.,]\\d))",
    "giu",
  );
  for (const m of s.matchAll(registration)) {
    const label = m[1]
      .trim()
      .replace(/^(?:для|составляет)\s*/i, "")
      .replace(/[–—:-]+$/, "")
      .trim();
    if (/взнос|не более|публикац|оплатить до/i.test(label)) continue;
    fees.push(
      [label, m[2].replace(/евро/i, "€").replace(/руб(?:лей|ля)?/i, "₽")]
        .filter(Boolean)
        .join(" · "),
    );
  }
  const tariffs = s.match(
    /(?:орг(?:анизационный)?\s*взнос|стоимость участия)[^.;]{0,112}составляет\s+(\d[\d ]{0,7}\s*руб.{1,220})/iu,
  )?.[1];
  if (tariffs) {
    const labels = [];
    for (const [, amount, mode] of tariffs.matchAll(
      /(\d[\d ]{0,7})\s*руб\.?\s+(очное участие|дистанционное участие|заочное участие|участие в круглом столе)/giu,
    ))
      labels.push(
        mode[0].toUpperCase() + mode.slice(1) + " · " + amount.trim() + " ₽",
      );
    if (labels.length >= 2) {
      const first = labels[0].split(" · ")[1];
      const index = fees.findIndex((f) => f.endsWith(first));
      if (index >= 0) fees.splice(index, 1);
      fees.push(...labels);
    }
  }
  const categories = categoryFees(s);
  const price = unique([...categories, ...fees]).slice(0, 8);
  const publishing = proceedings(s, url);
  const attendance = require("./participation.cjs").attendance(s);
  const extra = submission(s);
  const range = s.match(
    /\b(\d{1,2})\s*[-–—]\s*(\d{1,2})\s+([a-z]+),?\s+(20\d\d)\b/i,
  );
  if (range) {
    const times = range
      .slice(1, 3)
      .map((n) => Date.parse(n + " " + range[3] + " " + range[4] + " UTC"));
    if (times.every(Number.isFinite) && times[0] <= times[1])
      extra.range = times.map((n) => new Date(n).toISOString().slice(0, 10));
  }
  const languages = s.match(
    /(?:официальные|рабочие) языки(?: конференции)?\s*[:–—-]\s*([^.;]{2,75})/i,
  )?.[1];
  return {
    ...extra,
    ...(Object.keys(publishing).length ? { proceedings: publishing } : {}),
    dates: mergeDates(deadlines(s), extra.dates),
    attendance,
    fees: price.length ? price.join("\n") : free ? "Бесплатно" : "",
    ...require("./publication.cjs").publication(s),
    languages: languages || extra.languages,
  };
}
const materials = (html, base) => {
  const result = [];
  for (const [, href, text] of html.matchAll(
    /<a\b[^>]*?href=["']([^"']+)["'][^>]*>([\s\S]{1,1000}?)<\/a>/gi,
  )) {
    const label =
      decodeHtml(text) ||
      text.match(/alt=["']([^"']+)/i)?.[1] ||
      href.split("/").pop();
    let filename = href.split("/").pop();
    try {
      filename = decodeURIComponent(filename);
    } catch {}
    const item = (label + " " + filename).replace(/[-_]/g, " ");
    const title =
      /архив|past editions|previous|прошлых лет|история конференции/i.test(
        label,
      )
        ? ""
        : /^(?:publication[s]?|indexing|indexation|публикаци[яи]|индексация|материалы конференции|сборник|论文出版|出版信息|kỷ yếu)(?:$|\s)|публикац\S* (?:статей|докладов|тезисов|материалов)|издание сборника|индексация материалов|информация для авторов|publication details|publication policy|paper publication|publication and indexing|publication\.html|出版与检索/i.test(
              item,
            )
          ? "Публикации"
          : /информационн.{0,10}(?:письм|сообщен)|циркуляр|informac\w*\s*pism|первое письмо|инф[.о]*[-_ ]?письм|info[-_ ]?letter|first announcement|call for papers|circular|征文通知|会议通知|thông báo hội thảo|thư mời|գիտաժողովի հրավեր|информ.{0,6}письм|info.{0,3}letter|cfp\.pdf|征文通知下载/i.test(
                item,
              )
            ? "Информационное письмо"
            : /требован.{0,20}(?:тезис|оформлен)|памятка участника|participation formats|submission guidelines|important dates|submission deadlines|投稿须知|重要日期|hạn nộp/i.test(
                  label,
                )
              ? label
              : /сайт (?:научной |международной )?(?:конференции|конгресса|симпозиума|форума)|conference (?:web)?site|официальный сайт мероприятия|страница события|event website|conference homepage|сайт мероприятия/i.test(
                    label,
                  )
                ? "Сайт конференции"
                : /взнос|тариф|стоимость участия|registration fees|fees and payment/i.test(
                      label,
                    )
                  ? "Тарифы"
                  : /публикация материалов|сборник (?:статей|тезисов|материалов)|proceedings|publications? (?:and|&) indexing|论文出版|论文发表|出版检索/i.test(
                        label,
                      )
                    ? "Публикации"
                    : "";
    if (!title) continue;
    try {
      const u = new URL(href.replaceAll("&amp;", "&"), base);
      if (
        ["http:", "https:"].includes(u.protocol) &&
        !u.username &&
        !u.password &&
        u.href !== base &&
        !result.some((r) => r.url === u.href)
      )
        result.push({ title: title.slice(0, 55), url: u.href });
    } catch {}
  }
  return result
    .sort(
      (a, b) =>
        Number(/Публикации|письмо|Сайт конференции/.test(b.title)) -
        Number(/Публикации|письмо|Сайт конференции/.test(a.title)),
    )
    .slice(0, 8);
};
async function pdf(data, signal) {
  const bin = [
    "/opt/homebrew/bin/pdftotext",
    "/usr/local/bin/pdftotext",
    "/usr/bin/pdftotext",
  ].find((p) => existsSync(p));
  if (!data.subarray(0, 5).equals(Buffer.from("%PDF-"))) return "";
  if (!bin) return require("./readLetter.cjs")(data, signal);
  return new Promise((resolve) => {
    const child = execFile(
      bin,
      ["-l", "12", "-", "-"],
      { timeout: 6500, signal, maxBuffer: 800000 },
      (err, out) => resolve(err ? "" : out),
    );
    child.stdin.on("error", () => {});
    child.stdin.end(data);
  });
}
function combine(out, extra) {
  if (extra.proceedings)
    out.proceedings = mergeProceedings(out.proceedings, extra.proceedings);
  if (extra.indexing && out.indexing)
    out.indexing = unique(
      [out.indexing, extra.indexing].join("\n").split("\n"),
    ).join("\n");
  for (const [k, v] of Object.entries(extra))
    if (
      v &&
      (!Array.isArray(v) || v.length) &&
      (!out[k] || (k === "fees" && v.includes("·") && !out.fees.includes("·")))
    )
      out[k] = v;
}

async function inspect(source, signal, html, existing = [], get = fetchPage) {
  const result = { references: [] },
    seen = new Set(),
    docs = [];
  const pending = [];
  function enqueue(links, depth) {
    for (const r of links) {
      if (
        !/^https?:\/\//i.test(r?.url) ||
        r.url === source ||
        result.references.some((x) => x.url === r.url)
      )
        continue;
      result.references.push({ title: r.title, url: r.url });
      if (
        depth <= 2 &&
        ((/(?:\.pdf)(?:$|[?#&])/i.test(r.url) &&
          !/архив|предыдущ|previous|анкет|образец|шаблон|template/i.test(
            r.title,
          )) ||
          /письмо|тарифы|требован.{0,20}(?:тезис|оформлен)|памятка участника|participation formats|submission|important dates|投稿须知|重要日期|hạn nộp|сайт конференции|публикаци|индексац|сборник|publication|indexing|proceedings|другой источник|дополнительный источник|call for papers/i.test(
            r.title,
          ))
      )
        pending.push({ ...r, url: r.url.replace(/^http:/, "https:"), depth });
    }
  }
  const read = async ({ url, depth, title }) => {
    if (seen.has(url) || signal.aborted) return;
    seen.add(url);
    const p =
      html && url === source
        ? { mime: "text/html", data: html, src: url }
        : await get(
            url,
            AbortSignal.any([signal, AbortSignal.timeout(8500)]),
            2,
            true,
          );
    let body = "";
    if (p.mime === "application/pdf") body = await pdf(p.data, signal);
    if (p.mime === "text/plain") body = p.data.toString();
    if (p.mime === "text/html") {
      const page = p.data.toString();
      if (!depth)
        for (const [, body] of page.matchAll(
          /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]+?)<\/script>/gi,
        )) {
          try {
            const schema = JSON.parse(body);
            const events = [schema]
              .flatMap((o) => o?.["@graph"] || o)
              .filter((x) => /Event$/.test(x?.["@type"]));
            for (const item of events) {
              if (
                typeof item.name !== "string" ||
                typeof item.startDate !== "string"
              )
                continue;
              const address = item.location?.address;
              const place = address?.addressCountry;
              const countryCode = require("./catalog.cjs").eventCountryCode(
                place?.name || place,
              );
              if (
                !countryCode ||
                !/^\d{4}-\d{2}-\d{2}(T|$)/.test(item.startDate) ||
                /EventCancelled|EventPostponed/.test(item.eventStatus)
              )
                continue;
              const details =
                typeof item.description === "string"
                  ? decodeHtml(item.description)
                  : "";
              const host = Array.isArray(item.organizer)
                ? item.organizer[0]
                : item.organizer;
              (result.structured ||= []).push({
                title: item.name,
                countryCode,
                start: item.startDate.slice(0, 10),
                end:
                  typeof item.endDate === "string"
                    ? item.endDate.slice(0, 10)
                    : "",
                city: address?.addressLocality,
                venue: item.location?.name,
                host: typeof host === "string" ? host : host?.name,
                source,
                evidence: [item.name, details].join(" ").slice(0, 1300),
              });
            }
            if (events.length !== 1) continue;
            const place = events[0].location,
              geo = place?.geo;
            if (
              geo &&
              require("./places.cjs").point([geo.latitude, geo.longitude])
            )
              result.location = [geo.latitude, geo.longitude].join(", ");
            if (typeof place?.name === "string")
              result.venue = place.name.slice(0, 200);
          } catch {}
        }
      const sections = require("./notices.cjs").sections(page, p.src);
      if (
        sections.length > 1 &&
        new Set(sections.map((x) => x.title)).size > 1
      ) {
        if (!depth) result.sections = sections;
        return;
      }
      if (depth < 2) enqueue(materials(page, p.src), depth + 1);
      if (!depth && /^https:\/\/easychair\.org\/cfp\//i.test(source)) {
        const url = page.match(
          /<td>Conference web page<\/td>\s*<td><a href="(https:\/\/[^"]+)"/i,
        )?.[1];
        if (url) enqueue([{ url, title: "Сайт конференции" }], 1);
      }
      body = decodeHtml(page)
        .split("О мероприятии")
        .pop()
        .split("Списки Поданные")[0];
    }
    if (!body) return;
    docs.push({
      url,
      title,
      body: body.replace(/\s+/g, " ").slice(0, 80000),
      depth,
    });
  };
  await read({ url: source, title: "Объявление", depth: 0 }).catch(() => {});
  enqueue(existing, 1);
  while (pending.length && seen.size < 6 && !signal.aborted) {
    pending.sort(
      (a, b) =>
        a.depth - b.depth ||
        Number(/Публикации|письмо|Сайт конференции/.test(b.title)) -
          Number(/Публикации|письмо|Сайт конференции/.test(a.title)),
    );
    await Promise.allSettled(
      pending.splice(0, Math.min(3, 6 - seen.size)).map(read),
    );
  }
  docs.sort((a, b) => a.depth - b.depth || a.url.localeCompare(b.url));
  for (const doc of docs) {
    const found = facts(doc.body, doc.url);
    if (doc.depth && (found.indexing || found.xploreStatus)) {
      const ref = result.references.find(
        (r) => r.url.replace(/^http:/, "https:") === doc.url,
      );
      if (ref && !/индексац/i.test(ref.title)) ref.title += " · индексация";
    }
    result.dates = mergeDates(result.dates, found.dates);
    combine(result, found);
  }
  const modes = require("./participation.cjs").attendance(
    docs.map((d) => d.body).join(". "),
  );
  if (docs.length) {
    result.attendance = modes;
    const snippets = docs.flatMap((d) =>
      d.body
        .split(/[.;\n]+/)
        .filter((s) =>
          /форм[аы] участия|(?:заочн|дистанционн|очн|онлайн)\S*[- ](?:участи|доклад|выступ|формат|трансляц)|выступ\S* (?:онлайн|дистанционно)|без (?:устного )?(?:доклада|выступления)|presentation (?:is )?(?:mandatory|required)|(?:online|virtual|in.person) presentations?/i.test(
            s,
          ),
        )
        .slice(0, 3)
        .map((s) => ({ url: d.url, text: s.trim().slice(0, 250) })),
    );
    if (snippets.length) {
      result.modeQuote = snippets[0].text;
      result.modeSource = snippets[0].url;
    }
  }
  result.references = result.references.slice(0, 12);
  return { ...result, docs, sourcesRead: docs.length };
}
function excerpt(body) {
  const chunks = [body.slice(0, 650)];
  for (const m of body.matchAll(
    /взнос|сборник|стоимость публикации|publication fee|стоимость участия|регистраци[яи]|индексир|ринц|scopus|web of science|формат участия|conference dates|registration fee|deadline|proceedings|дистанционн/gi,
  )) {
    if (m.index < 570) continue;
    chunks.push(body.slice(m.index - 70, m.index + 150));
    if (chunks.length >= 6) break;
  }
  return chunks.join(" … ");
}
async function enrich(rows, signal, notify = () => {}) {
  const queue = rows.filter((x) => x.source);
  await Promise.allSettled(
    Array.from({ length: 3 }, async () => {
      while (queue.length && !signal.aborted) {
        const r = queue.shift(),
          f = await inspect(r.source, signal, undefined, r.references);
        for (const k of [
          "fees",
          "languages",
          "indexing",
          "indexHistory",
          "xploreStatus",
          "ieeeRole",
          "attendance",
          "submission",
          "venue",
          "location",
          "email",
        ])
          if (
            f[k] &&
            (!r[k] ||
              (k === "fees" && f[k].includes("·") && !r[k].includes("·")))
          )
            r[k] = f[k];
        if (f.modeQuote) {
          r.modeQuote = f.modeQuote;
          r.modeSource = f.modeSource;
          if (f.attendance) r.attendance = f.attendance;
        }
        if (f.proceedings)
          r.proceedings = mergeProceedings(r.proceedings, f.proceedings);
        if (f.indexing)
          r.indexing = unique(
            [r.indexing, f.indexing].join("\n").split("\n"),
          ).join("\n");
        if (f.range && f.range[0] === r.start && !r.end) r.end = f.range[1];
        if (f.dates?.length) {
          r.dates = mergeDates(r.dates, f.dates);
          r.abstractDue ||= f.dates.find((d) => d.label === "Аннотация")?.date;
          r.deadline ||= r.abstractDue;
        }
        r.references = [
          ...new Map(
            [...(r.references || []), ...f.references].map((l) => [l.url, l]),
          ).values(),
        ];
        notify(r);
      }
    }),
  );
}
function mergeDates(a = [], b = []) {
  return [
    ...new Map([...a, ...b].map((x) => [x.label + "|" + x.date, x])).values(),
  ];
}
module.exports = { mergeDates, facts, materials, inspect, excerpt, enrich };

function submission(s) {
  const dates = [];
  const add = (label, date) => {
    if (
      date &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date)
    )
      dates.push({ label, date });
  };
  const parts = s.split(/(?<=[.!?。])\s+|[;；。]/u);
  let words = "",
    email = "",
    languages = "";
  for (const sentence of parts) {
    if (
      /(?:language|abstracts?|presentations?).{0,55}\bEnglish\b/i.test(sentence)
    )
      languages = "Английский";
    const label = /abstract|аннотаци|摘要|tóm tắt/i.test(sentence)
      ? "Аннотация"
      : /full paper|полных статей|全文|toàn văn/i.test(sentence)
        ? "Полная статья"
        : /registration deadline|регистраци[яи] до|报名截止|hạn đăng ký/i.test(
              sentence,
            )
          ? "Регистрация"
          : "";
    if (!label) continue;
    if (label === "Аннотация") {
      const w = sentence.match(
        /(?:approximately |about |up to |не более |около )?\d{2,4}\s*(?:words?|слов|字|từ)/i,
      )?.[0];
      if (w)
        words = w
          .replace(/approximately |about /i, "около ")
          .replace(/up to /i, "до ")
          .replace(/words?/i, "слов");
    }
    if (!/deadline|submit|\bby\b|до |при[её]м|截止|hạn/i.test(sentence))
      continue;
    const contact = sentence.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0];
    if (contact && !email) email = contact;
    const m = sentence.match(
      /(?:\bby\b|deadline|until|before|due|до|срок подачи)\s*[:–—-]?\s*(?:(\d{1,2})\s+([a-zа-яё]+)|([a-z]+)\s+(\d{1,2})),?\s+(20\d\d)/i,
    );
    if (m) {
      const month = (m[2] || m[3]).toLowerCase();
      const ix =
        "января февраля марта апреля мая июня июля августа сентября октября ноября декабря"
          .split(" ")
          .indexOf(month);
      const d = Date.parse(
        [
          m[1] || m[4],
          ix >= 0
            ? "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[ix]
            : month,
          m[5],
          "UTC",
        ].join(" "),
      );
      if (
        Number.isFinite(d) &&
        new Date(d).getUTCDate() === Number(m[1] || m[4])
      )
        add(label, new Date(d).toISOString().slice(0, 10));
    }
    const cn = sentence.match(/截止.{0,9}(20\d\d)年(\d{1,2})月(\d{1,2})日/);
    const vn = sentence.match(/hạn.{0,40}?(\d{1,2})\/(\d{1,2})\/(20\d\d)/i);
    if (cn || vn)
      add(
        label,
        [
          cn?.[1] || vn[3],
          (cn?.[2] || vn[2]).padStart(2, "0"),
          (cn?.[3] || vn[1]).padStart(2, "0"),
        ].join("-"),
      );
  }
  const out = { dates };
  if (words) out.submission = "Аннотация · " + words;
  if (email) out.email = email;
  if (languages) out.languages = languages;
  return out;
}
