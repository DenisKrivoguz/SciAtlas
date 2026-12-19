const { decodeHtml } = require("./profiles.cjs");
const { ministryCalls } = require("./ministry.cjs");
const { matchEventTopics } = require("./catalog.cjs");
const rnf = "https://rscf.ru/contests/",
  rgo = "https://grant.rgo.ru/";
const months =
  "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(
    " ",
  );
function iso(day, month, year) {
  const date = [
    year,
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
  return Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().startsWith(date)
    ? date
    : "";
}
function readRnf(html) {
  if (!html.includes("contest-name"))
    throw Error("Не удалось прочитать список РНФ");
  const rows = [];
  for (const block of html
    .split(
      /class="classification-table-row classification-parent-row contest-table-row"/,
    )
    .slice(1)) {
    const title = decodeHtml(
      block.match(/class="contest-name">([\s\S]*?)<\/div>/)?.[1],
    );
    const evidence = decodeHtml(
      block.match(/class="contest-date">([\s\S]*?)<\/div>/)?.[1],
    );
    const m = evidence.match(/до\s+(\d\d)\.(\d\d)\.(20\d\d)/i);
    if (!m || !title) continue;
    const deadline = iso(m[1], m[2], m[3]);
    const path = block.match(
      /<a\s+href="(\/upload\/iblock\/[^"]+\.pdf)"[^>]*>\s*<span>\s*Конкурсная документация\s*<\/span>/i,
    )?.[1];
    const documentsUrl = path ? new URL(path, rnf).href : "";
    rows.push({
      title,
      agency: "РНФ",
      deadline,
      evidence,
      sourceUrl: rnf,
      documentsUrl,
    });
  }
  return rows;
}
function readRgo(html) {
  if (!/грантовыми заявками РГО/i.test(html))
    throw Error("Не удалось прочитать список РГО");
  const rows = [];
  for (const match of html.matchAll(
    /<h3>\s*([^<>]+ гранты)\s*<\/h3>\s*<h3>([\s\S]*?)<\/h3>/gi,
  )) {
    const evidence = decodeHtml(match[2]);
    const m = evidence.match(/(?:по|до)\s+(\d{1,2})\s+([а-я]+)\s+(20\d\d)/i);
    if (!m) continue;
    rows.push({
      title: match[1].trim() + " РГО",
      agency: "РГО",
      deadline: iso(m[1], months.indexOf(m[2].toLowerCase()) + 1, m[3]),
      evidence,
      sourceUrl: rgo,
      documentsUrl: "https://rgo.ru/activity/grants/documents/",
    });
  }
  return rows;
}
const subjectAreas = {
  "Науки о Земле": /наук[иа] о земле|географи|геонаук|геофизик/i,
  "Науки о жизни": /наук[иа] о жизни|биологическ/i,
  Информатика: /информатик|информационн.{1,5}технолог/i,
};
function readConditions(text) {
  const plain = text.replace(/\s+/gu, " ").trim();
  const snippet = (re) =>
    plain.split(/(?<=[.!?])\s+/u).find((s) => s.length < 600 && re.test(s)) ||
    "";
  return {
    priorities: Object.keys(subjectAreas)
      .filter((k) => subjectAreas[k].test(plain))
      .join(", "),
    eligibility: snippet(
      /заявител.{0,30}(?:могут|явля)|руководител.{0,24}(?:может|должен)|к участию.{0,12}допуск/i,
    ),
    fees:
      snippet(/размер.{0,25}гранта.{0,110}(?:руб|млн)/i).match(
        /(?:от )?\d+(?:[.,]\d+)?(?:\s*(?:до|–|—|-)\s*\d+(?:[.,]\d+)?)?\s*(?:млн|миллион\S*)\s*(?:рублей|руб)?(?: в год| ежегодно)?/i,
      )?.[0] || "",
    partner: snippet(
      /(?:иностранн|зарубежн|китайск|вьетнамск).{0,26}(?:партн|коллектив|организац)/i,
    ),
  };
}
async function fundCalls(
  input,
  signal,
  page,
  direct,
  emit,
  missed = [],
  inspect,
) {
  if (
    !input.countries?.includes("RU") ||
    !["", "Все виды", "Гранты"].includes(input.type || "") ||
    !["", "Все уровни", "Федеральные"].includes(input.scope || "") ||
    input.extra?.trim()
  )
    return [];
  const archive =
    input.from && input.from < new Date().toLocaleDateString("sv-SE");
  async function catalog(url, read) {
    const rows = read(await page(url, signal))
      .filter((row) => {
        if (
          !row.deadline ||
          row.deadline < input.from ||
          row.deadline > input.to
        )
          return false;
        return true;
      })
      .map((row) => ({ ...row, kind: "Грант", countryCode: "RU" }));
    const accepted = [];
    let next = 0;
    async function worker() {
      while (next < rows.length && !signal.aborted) {
        const row = rows[next++];
        const body =
          row.documentsUrl && inspect
            ? await inspect(row.documentsUrl, signal)
                .then((f) => f.docs.map((d) => d.body).join(" "))
                .catch(() => "")
            : "";
        const detail = readConditions(body);
        const text = [
          row.title,
          row.agency,
          row.agency === "РНФ"
            ? "Российский научный фонд"
            : "Русское географическое общество",
          body,
        ].join(" ");
        if (
          input.q?.trim() &&
          !text.toLowerCase().includes(input.q.trim().toLowerCase())
        )
          continue;
        const hits = matchEventTopics(
          { title: row.title, evidence: body },
          input.topics || [],
        );
        const earth =
          detail.priorities.includes("Науки о Земле") &&
          input.topics?.some((t) =>
            /ГИС|ДЗЗ|Географ|Гидролог|Климат|Геолог|Почвоведение|Ландшафт|Земной покров/.test(
              t,
            ),
          );
        const match = hits.length || earth || !input.topics?.length;
        if (
          !match &&
          detail.priorities &&
          !/всем отраслям|любым направлениям/i.test(body)
        )
          continue;
        Object.assign(row, detail, {
          terms: detail.partner,
          matchedTopics: hits,
          theme: match
            ? hits.join(", ") || detail.priorities
            : "Тематика требует уточнения",
        });
        if (!signal.aborted) {
          accepted.push(row);
          emit([row]);
        }
      }
    }
    await Promise.all([worker(), worker()]);
    return accepted;
  }
  const jobs = [
    ministryCalls(input, signal, page, direct, emit),
    catalog(archive ? rnf : rnf + "?status=acceptance", readRnf),
    catalog(rgo, readRgo),
  ];
  const results = await Promise.allSettled(jobs);
  signal.throwIfAborted();
  results.forEach((v, i) => {
    if (v.status === "rejected") missed.push(["Минобрнауки", "РНФ", "РГО"][i]);
  });
  if (results.every((v) => v.status === "rejected"))
    throw Error("Не удалось открыть каталоги грантов");
  return results.flatMap((v) => (v.status === "fulfilled" ? v.value : []));
}
module.exports = { readConditions, readRnf, readRgo, fundCalls };
