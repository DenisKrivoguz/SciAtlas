const { decodeHtml } = require("./profiles.cjs");
const { matchEventTopics } = require("./catalog.cjs");
const catalog = "https://minobrnauki.gov.ru/grants/grants/";
const months =
  "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(
    " ",
  );
function readCall(html, url, input) {
  const article = html.match(
    /<article class="post"[^>]*>([\s\S]+?)<\/article>/i,
  )?.[1];
  if (!article) return;
  const title = decodeHtml(article.match(/<h1[^>]*>([\s\S]+?)<\/h1>/)?.[1]);
  const published = article.match(/class="post-date-day">[^<]*(20\d\d)/)?.[1];
  const body = article.split('class="post-body">')[1] || "";
  const text = decodeHtml(body);
  if (!title || !text || /итоги|победител|результаты конкурса/i.test(title))
    return;
  const re =
    /(?:подать заявк[иу]|заявки принимаются|при[её]м заявок|заявки можно подать)[^.!?]{0,80}?(?:до|по) (\d{1,2}) ([а-я]+)(?: (20\d\d))?/gi;
  const dates = new Set();
  let evidence;
  for (const [phrase, d, m, y] of text.matchAll(re)) {
    if (!months.includes(m.toLowerCase()) || !(y || published)) continue;
    const date =
      (y || published) +
      "-" +
      String(months.indexOf(m.toLowerCase()) + 1).padStart(2, "0") +
      "-" +
      d.padStart(2, "0");
    if (
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      continue;
    dates.add(date);
    evidence = phrase;
  }
  if (dates.size !== 1) return;
  const [deadline] = dates;
  if (deadline < input.from || deadline > input.to) return;
  const combined = [title, text, "Минобрнауки России"].join(" ").toLowerCase();
  if (input.q?.trim() && !combined.includes(input.q.trim().toLowerCase()))
    return;
  if (
    input.topics?.length &&
    !matchEventTopics({ title, evidence: text }, input.topics).length
  )
    return;
  const links = [
    ...new Set(
      [
        ...body.matchAll(
          /href="https?:\/\/promote\.budget\.gov\.ru(\/public\/minfin\/selection\/view\/[a-f0-9-]+)[^"]*"/gi,
        ),
      ].map((m) => "https://promote.budget.gov.ru" + m[1]),
    ),
  ];
  const fees = [
    ...new Set(
      [
        ...text.matchAll(
          /размер гранта (?:составит |составляет )?(до [\d,.]+ (?:млн|тыс\.?) рублей)/gi,
        ),
      ].map((m) => m[1]),
    ),
  ].join(" · ");
  return {
    title,
    deadline,
    agency: "Минобрнауки России",
    countryCode: "RU",
    kind: "Грант",
    sourceUrl: url,
    evidence,
    fees,
    applicationUrl: links.length === 1 ? links[0] : "",
    extraLinks: links.map((url, i) => ({ url, title: "Отбор " + (i + 1) })),
    terms: decodeHtml(body.match(/<p[^>]*>([\s\S]+?)<\/p>/)?.[1]).slice(0, 450),
  };
}
async function ministryCalls(input, signal, page, direct, emit) {
  if (
    !input.countries?.includes("RU") ||
    !["", "Все виды", "Гранты"].includes(input.type || "") ||
    !["", "Все уровни", "Федеральные"].includes(input.scope || "") ||
    input.extra?.trim()
  )
    return [];
  const rows = direct(catalog, await page(catalog, signal))
    .slice(0, 8)
    .filter((x) => {
      const y = Number(x.summary.match(/Гранты (20\d\d)/)?.[1]);
      return (
        !y ||
        (y >= Number(input.from?.slice(0, 4) || 0) - 1 &&
          y <= Number(input.to?.slice(0, 4) || 9999))
      );
    });
  const res = await Promise.allSettled(
    rows.map(async ({ url }) => {
      const row = readCall(await page(url, signal), url, input);
      if (row && !signal.aborted) emit([row]);
      return row;
    }),
  );
  signal.throwIfAborted();
  if (!rows.length || res.every((r) => r.status === "rejected"))
    throw Error("Не удалось прочитать объявления Минобрнауки");
  return res.flatMap((r) =>
    r.status === "fulfilled" && r.value ? [r.value] : [],
  );
}
module.exports = { catalog, readCall, ministryCalls };
