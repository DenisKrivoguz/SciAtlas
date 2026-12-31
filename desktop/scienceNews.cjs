const { decodeHtml } = require("./profiles.cjs");
const { schedule } = require("./dates.cjs");
const { completed } = require("./webstream.cjs");
const { visitKind } = require("./eventPurpose.cjs");
const origin = "https://xn--80aa3ak5a.xn--p1ai";
const index = origin + "/sitemap/sitemap-iblock-4.xml";
function links(xml, input) {
  const picks = [[], []];
  for (const m of xml.matchAll(
    /<loc>([^<]+)<\/loc>\s*<lastmod>(\d{4}[^<]*)/g,
  )) {
    const [, url, updated] = m;
    if (
      !url.startsWith(origin + "/news/") ||
      +updated.slice(0, 4) < +input.from.slice(0, 4) - 1 ||
      updated.slice(0, 10) > input.to ||
      /zavershil|itogi-|startoval|proshel|sostoyalsya|proshlo|prodolzha/.test(
        url,
      )
    )
      continue;
    const satellite = /sputnik[a-z-]*kongressa-molodykh/.test(url);
    const main = /kongress[a-z-]*molodykh/.test(url);
    if (
      (input.type === "Спутник" && !satellite) ||
      (input.type === "Конгресс" && satellite)
    )
      continue;
    if (satellite || (main && /proydet|sostoitsya|registrats/.test(url)))
      picks[0].push({ url, updated });
    else if (
      /forum|kongress|vystavk|sammit|festival/.test(url) &&
      /proydet|sostoitsya|registrats|priem-zayavok/.test(url)
    )
      picks[1].push({ url, updated });
  }
  return [
    ...new Set(
      picks.flatMap((g) =>
        g
          .sort((a, b) => b.updated.localeCompare(a.updated))
          .slice(0, 8)
          .map((x) => x.url),
      ),
    ),
  ];
}
function announcement(source, html) {
  const title = decodeHtml(
    html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "",
  );
  const time = html.match(/<time\b[^>]*>([\s\S]*?)<\/time>/i);
  if (!title || !time) return [];
  const year = decodeHtml(time[1]).match(/20\d{2}/)?.[0];
  const lead = decodeHtml(
    html.slice(time.index + time[0].length, time.index + 8000),
  ).slice(0, 640);
  const first = lead.split(/[.!?]\s/)[0];
  if (!/состоится|пройд[её]т|состоятся|пройдут|будет проходить/.test(first))
    return [];
  const date = first.match(
    /(?:^|\s)(?:с\s+)?\d{1,2}(?:\s+[а-я]+)?\s*(?:по|[–—-])\s*\d{1,2}\s+(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)(?:\s+20\d\d)?/i,
  )?.[0];
  if (!date || !year) return [];
  const slot = schedule(
    date
      .trim()
      .replace(/^с\s+/i, "")
      .replace(/^(\d+)\s+по\s+/, "$1–") +
      (/20\d\d/.test(date) ? "" : " " + year),
  )[0];
  if (!slot?.start) return [];
  const kind = visitKind({ title: title + " " + first });
  if (kind === "Другое") return [];
  const place =
    first.match(
      /(?:^|\s)в\s+([А-ЯЁ][а-яё]+(?:-[А-Яа-яЁё]+)*(?: области| крае)?)/,
    )?.[1] || "";
  const city =
    {
      Чите: "Чита",
      "Ростове-на-Дону": "Ростов-на-Дону",
      Москве: "Москва",
      Сочи: "Сочи",
      "Санкт-Петербурге": "Санкт-Петербург",
      Казани: "Казань",
      Новосибирске: "Новосибирск",
    }[place] || "";
  const location =
    city ||
    place.replace(/ой области$/, "ая область").replace(/ом крае$/, "ий край");
  const name =
    kind === "Спутник" && /конгресса молодых уч[её]ных/i.test(first)
      ? "Мероприятие-спутник Конгресса молодых учёных" +
        (location ? " · " + location : "")
      : title;
  return [
    {
      kind,
      title: name,
      start: slot.start,
      end: slot.end,
      city,
      place: location,
      countryCode: "RU",
      source,
      evidence: lead,
      terms: first,
    },
  ];
}
async function news(input, page, signal, emit, missed) {
  const urls = links(await page(index, signal), input);
  const seen = new Set();
  for await (const result of completed(
    urls.map((url) => async () => announcement(url, await page(url, signal))),
    signal,
    2,
  )) {
    if (result.failed) {
      if (!missed.includes("Наука.рф")) missed.push("Наука.рф");
      continue;
    }
    for (const row of result.rows) {
      const key = row.title + row.start;
      if (!seen.has(key)) {
        seen.add(key);
        emit([row]);
      }
    }
  }
  return [];
}
module.exports = { news, announcement, links, index };
