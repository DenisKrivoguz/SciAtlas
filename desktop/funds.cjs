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
async function fundCalls(input, signal, page, direct, emit, missed = []) {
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
        const text = [
          row.title,
          row.agency,
          row.agency === "РНФ"
            ? "Российский научный фонд"
            : "Русское географическое общество",
        ]
          .join(" ")
          .toLowerCase();
        if (!text.includes(input.q?.trim().toLowerCase() || "")) return false;
        return (
          !input.topics?.length || matchEventTopics(row, input.topics).length
        );
      })
      .map((row) => ({ ...row, kind: "Грант", countryCode: "RU" }));
    if (rows.length && !signal.aborted) emit(rows);
    return rows;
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
module.exports = { readRnf, readRgo, fundCalls };
