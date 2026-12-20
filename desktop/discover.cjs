const { inspect, excerpt } = require("./facts.cjs");
const local = {
  RU: "научная конференция информационное письмо",
  KZ: "ғылыми конференция ақпараттық хат",
  BY: "навуковая канферэнцыя інфармацыйны ліст",
  CN: "学术会议 征文通知",
  VN: "hội thảo khoa học thông báo",
  TH: "การประชุมวิชาการ",
  ID: "konferensi ilmiah",
  UZ: "ilmiy konferensiya axborot xati",
  KG: "илимий конференция",
  AM: "գիտաժողով հրավեր",
  TJ: "конференсияи илмӣ",
  TR: "bilimsel konferans",
  MN: "эрдэм шинжилгээний хурал",
  TM: "ylmy maslahat",
  AZ: "elmi konfrans",
};
const edu = {
  CN: "edu.cn",
  VN: "edu.vn",
  KZ: "edu.kz",
  UZ: "edu.uz",
  IN: "ac.in",
  TH: "ac.th",
  ID: "ac.id",
  TR: "edu.tr",
  MY: "edu.my",
  JP: "ac.jp",
  UK: "ac.uk",
  GB: "ac.uk",
  AU: "edu.au",
};
const english = {
  ГИС: "GIS",
  ДЗЗ: "remote sensing",
  "Искусственный интеллект": "artificial intelligence",
  Гидрология: "hydrology",
  Ландшафтоведение: "landscape",
  "Земной покров": "land cover",
  Почвоведение: "soil science",
  Урбанистика: "urban studies",
  Климатология: "climate",
  Агрономия: "agronomy",
  "Цифровые двойники": "digital twin",
  Экология: "ecology",
  Геология: "geology",
  География: "geography",
  Биология: "biology",
  Медицина: "medicine",
  Химия: "chemistry",
  Экономика: "economics",
  Физика: "physics",
  Математика: "mathematics",
  Педагогика: "education",
};
function queries(job, input) {
  const code = job.code,
    country = new Intl.DisplayNames("en", { type: "region" }).of(code);
  const region = code.toLowerCase(),
    domain = edu[code] || region;
  const year = (job.from || input.from || "").slice(0, 4);
  const tags = [input.q, ...(input.topics || [])].filter(Boolean);
  const topics = tags.map((tag) => english[tag] || tag);
  const focus = topics.slice(0, 4).join(" OR ");
  const native = (input.topics || [])
    .map(
      (t) =>
        require("./topicMatch.cjs").nativeTopic(t, code) ||
        (code === "RU" ? t : ""),
    )
    .filter(Boolean);
  const channel = {
    RU: "мероприятия вуз научные конференции",
    CN: "学术活动 会议通知",
    VN: "sự kiện hội nghị khoa học",
    AM: "համալսարան գիտաժողով",
    KZ: "университет ғылыми конференция",
    UZ: "universitet ilmiy anjuman",
  }[code];
  const term = local[code] || "scientific conference call for papers";
  return [
    ...new Set([
      term + " " + year + " site:" + domain,
      ...(["KZ", "AM", "UZ", "KG", "BY", "TJ", "AZ", "TM"].includes(code)
        ? [
            "научная конференция " +
              year +
              " информационное письмо site:" +
              region,
            ...tags.map((t) =>
              [t, "конференция", year, "site:" + region].join(" "),
            ),
          ]
        : []),
      ...(code === "KZ"
        ? [
            "site:enu.kz конференция " + year,
            "site:nu.edu.kz conference " + year,
            "site:farabi.university конференция " + year,
          ]
        : []),
      ...(channel ? [channel + " " + year + " site:" + region] : []),
      ...native.map((t) => [term, t, year, "site:" + region].join(" ")),
      "site:" + region + " " + term + " " + year + " filetype:pdf",
      "university conference " + year + " " + country + " " + focus,
      "site:" +
        region +
        " " +
        year +
        " filetype:pdf " +
        (code === "RU"
          ? "конференция информационное письмо"
          : "call for papers"),
      ...(code === "RU"
        ? [
            "site:ras.ru конференция " +
              year +
              " " +
              (input.topics || []).slice(0, 4).join(" OR "),
            "site:edu.ru конференция " + year,
          ]
        : []),
      ...(code === "RU"
        ? tags.map((t) => ["site:ras.ru", "конференция", year, t].join(" "))
        : []),
      ...topics.map((t) =>
        [country, t, year, "conference registration"].join(" "),
      ),
    ]),
  ];
}
const eventKinds = [
  ["Симпозиум", /симпозиум|symposium|研讨会/iu],
  ["Конгресс", /конгресс|congress/iu],
  ["Научная школа", /научная школа|summer school/iu],
  ["Семинар", /семинар|seminar/iu],
  ["Практикум", /практикум|воркшоп|workshop/iu],
  ["Форум", /форум|forum/iu],
  [
    "Конференция",
    /конференц|conference|大会|会议|hội thảo|hội nghị|գիտաժողով|konferensiya|ประชุมวิชาการ|konferensi/iu,
  ],
];
const kindOf = (s) => eventKinds.find(([, re]) => re.test(s))?.[0];
// Put event dates and the matched programme section ahead of navigation and footers.
function passage(body, input) {
  const { matchEventTopics } = require("./topicMatch.cjs");
  const parts = body.match(/.{1,190}(?:[.。!?;]\s+|\s+|$)|.{1,190}/gu) || [];
  const query = input.q?.trim().toLowerCase();
  const topics = input.topics || [];
  let best = 0;
  let top = -1;
  for (const [i, part] of parts.entries()) {
    const score =
      (part.includes(input.from?.slice(0, 4)) ? 5 : 0) +
      (query && part.toLowerCase().includes(query) ? 5 : 0) +
      (topics.length && matchEventTopics({ title: part }, topics).length
        ? 4
        : 0) +
      (kindOf(part) ? 1 : 0);
    if (score > top) {
      top = score;
      best = i;
    }
  }
  if (top < 4) return excerpt(body);
  const match = parts[best];
  return match.trim() + " … " + excerpt(body.replace(match, " "));
}
// Yield small batches. One slow host must not hold up the whole list.
async function* expand(rows, signal, input, read = inspect) {
  const { matchEventTopics } = require("./topicMatch.cjs");
  const hits = (s) => matchEventTopics({ title: s }, input.topics || []).length;
  const rank = (r) => {
    const text = r.title + " " + r.summary;
    return (
      hits(text) * 5 +
      (kindOf(text) ? 3 : 0) +
      Number(text.includes(input.from?.slice(0, 4)))
    );
  };
  const ranked = rows
    .map((row) => ({ row, score: rank(row) }))
    .sort((a, b) => b.score - a.score);
  const seen = new Set();
  for (let i = 0; i < ranked.length; i += 3) {
    signal.throwIfAborted();
    const batch = ranked.slice(i, i + 3).map((x) => x.row);
    const results = await Promise.allSettled(
      batch.map((r) => read(r.url, signal)),
    );
    signal.throwIfAborted();
    const pages = new Map(),
      structured = [];
    for (const [j, r] of batch.entries()) {
      const data = results[j].value;
      for (const row of data?.structured || []) {
        const kind = kindOf(row.title) || kindOf(row.evidence);
        if (
          !kind ||
          row.countryCode !== input.countryCode ||
          (input.format &&
            input.format !== "Все форматы" &&
            input.format !== kind) ||
          (input.q &&
            !row.evidence.toLowerCase().includes(input.q.trim().toLowerCase()))
        )
          continue;
        if (input.topics?.length && !hits(row.evidence)) continue;
        structured.push({ ...row, kind });
      }
      for (const doc of data?.docs || []) {
        if (!kindOf(doc.body) && !kindOf(r.title)) continue;
        if (!seen.has(doc.url))
          pages.set(doc.url, {
            url: doc.url,
            title: doc.depth ? doc.title + " · " + r.title : r.title,
            summary: passage(doc.body, input),
          });
      }
      if (!seen.has(r.url) && !pages.has(r.url) && !data?.docs?.length)
        pages.set(r.url, r);
    }
    const exact = new Set(structured.map((r) => r.source));
    const pending = [...pages.values()].filter((r) => !exact.has(r.url));
    for (const url of pages.keys()) seen.add(url);
    yield {
      pending,
      structured,
      checked: i + batch.length,
      total: ranked.length,
    };
  }
}
// Keep discovery independent of a particular university or event. An index
// supplies candidates only. Conditions must come from the linked record.
const directoriesByGroup = {
  events: {
    RU: ["https://events.spbu.ru/"],
    CN: ["https://genetics.cas.cn/jixs/yg/index.html"],
  },
  funds: { CN: ["https://www.nsfc.gov.cn/"], VN: ["https://nafosted.gov.vn/"] },
};
function announcements(html, base, group) {
  const { decodeHtml } = require("./profiles.cjs");
  const pattern =
    group === "events"
      ? /конференц|симпозиум|научн\S* школ|конгресс|семинар|会议|大会|研讨会|论坛|conference|symposium|workshop|hội thảo/iu
      : /指南|征集|项目申请|mời nộp|tiếp nhận hồ sơ|thông báo.{0,90}(?:tài trợ|đề tài)|call for proposals/iu;
  const found = new Map();
  for (const [, href, text] of html.matchAll(
    /<a\b[^>]*?\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const title = decodeHtml(text)
      .replace(/^.{0,160}?target="_blank">/, "")
      .trim();
    if (
      title.length < 10 ||
      !pattern.test(title) ||
      /школьник|итоги|результаты конкурса|kết quả/iu.test(title)
    )
      continue;
    let url;
    try {
      url = new URL(href.replaceAll("&amp;", "&"), base);
    } catch {
      continue;
    }
    url.hash = "";
    if (
      url.origin !== new URL(base).origin ||
      url.href === base ||
      url.username ||
      url.password
    )
      continue;
    if (!found.has(url.href))
      found.set(url.href, {
        url: url.href,
        title: title.slice(0, 180),
        summary: title.slice(180, 620),
      });
  }
  return [...found.values()];
}
function directories(job, input, page, signal) {
  return (directoriesByGroup[input.group]?.[job.code] || []).map(
    async (url) => {
      const html = await page(url, signal);
      const rows = announcements(html, url, input.group);
      const v = require("./venues.cjs");
      if (url !== v.spbu) return rows;
      const dated = v.university(html);
      const known = new Set(dated.map((r) => r.sourceUrl));
      const current = new Set(
        dated.filter((r) => v.inRange(r, input)).map((r) => r.sourceUrl),
      );
      return rows.filter((r) => !known.has(r.url) || current.has(r.url));
    },
  );
}
module.exports = {
  queries,
  expand,
  directories,
  announcements,
  passage,
  kindOf,
};
