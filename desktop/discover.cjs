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
  const term = local[code] || "scientific conference call for papers";
  return [
    ...new Set([
      term + " " + year + " site:" + domain,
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
            !/конференц|симпозиум|conference|symposium|workshop|congress|форум|конгресс|会议|hội thảo|научная школа|семинар/i.test(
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
module.exports = { queries, expand };
