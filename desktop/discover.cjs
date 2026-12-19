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
  const topics = [input.q, ...(input.topics || [])]
    .filter(Boolean)
    .map((tag) => english[tag] || tag);
  const focus = topics.length ? topics.join(" OR ") : "";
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
      ...(channel ? [channel + " " + year + " site:" + region] : []),
      ...native
        .slice(0, 5)
        .map((t) => [term, t, year, "site:" + region].join(" ")),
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
              (input.topics || []).join(" OR "),
            "site:edu.ru конференция " + year,
          ]
        : []),
      ...topics.map((t) =>
        [country, t, year, "conference registration"].join(" "),
      ),
    ]),
  ];
}
async function expand(rows, signal) {
  const check = AbortSignal.any([signal, AbortSignal.timeout(24000)]);
  const queue = rows.slice(0, 18);
  const docs = new Map();
  await Promise.allSettled(
    Array.from({ length: 3 }, async () => {
      while (queue.length && !check.aborted) {
        const r = queue.shift();
        const data = await inspect(r.url, check).catch(() => null);
        if (!data) continue;
        for (const x of data.docs) {
          if (
            !/конференц|симпозиум|conference|symposium|workshop|congress|форум|конгресс|会议|hội thảo|hội nghị|գիտաժողով|конференция|konferensiya|конференц|научная школа|семинар/i.test(
              x.body,
            )
          )
            continue;
          docs.set(x.url, {
            url: x.url,
            title: x.depth ? x.title + " · " + r.title : r.title,
            summary: excerpt(x.body),
          });
        }
      }
    }),
  );
  return [...docs.values(), ...rows.filter((x) => !docs.has(x.url))];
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
  return (directoriesByGroup[input.group]?.[job.code] || []).map(async (url) =>
    announcements(await page(url, signal), url, input.group),
  );
}
module.exports = { queries, expand, directories, announcements };
