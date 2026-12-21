// A single annual index can cover multiple countries. Read only the pages
// advertised by its pagination and open academic calls in the requested period.
const { decodeHtml } = require("./profiles.cjs");
const {
  eventCountryCode,
  fitsResearchAudience,
  matchEventTopics,
} = require("./catalog.cjs");
const { kindOf, passage } = require("./discover.cjs");
const { russianDate } = require("./notices.cjs");
const origin = "https://konferencii.ru";
const clean = (s) =>
  decodeHtml(
    s.replace(/<!--[\s\S]*?-->/g, "").replace(/&(?:ndash|mdash);/g, "–"),
  );
function cards(html, input) {
  const out = [];
  for (const raw of html
    .split(/<div\s+class=["']index_cat_txt["'][^>]*>/i)
    .slice(1)) {
    const a = raw.match(
      /<a\b[^>]*href=["'](\/info\/\d+)["'][^>]*>([\s\S]*?)<\/a>/i,
    );
    if (!a) continue;
    const title = clean(a[2]),
      kind = kindOf(title);
    if (
      !kind ||
      !fitsResearchAudience({ title, kind }) ||
      /монографи|журнал|конкурс|школьник|заочная конференция/i.test(title)
    )
      continue;
    const host = clean(
      raw.match(
        /id=["']short-organizers-\d+["'][^>]*>([\s\S]*?)<\/span>/i,
      )?.[1] || "",
    );
    if (
      !/университет|институт|академи[ия]|кафедр|факультет|фгб|фга|фгбун|(?:^| )РАН|university|academy|institute/iu.test(
        host,
      ) ||
      /^(?:ООО|АНО ДПО|ИП |Издательств)/iu.test(host)
    )
      continue;
    const where = clean(
      raw.match(/class=["']ross_p["'][^>]*>[\s\S]*?<b>([^<>]+)<\/b>/i)?.[1] ||
        "",
    );
    const [country, city] = where.split(/,\s*/);
    const countryCode = eventCountryCode(country);
    if (!input.countries.includes(countryCode)) continue;
    const dates = clean(raw.slice(0, a.index));
    const [when, until] = dates.split(/срок заявок\s*:/i);
    const m = when.split(/\s+[—–-]\s+/),
      start = russianDate(m[0])?.start,
      end = russianDate(m[1] || m[0])?.end;
    if (!start || !end || end < start || end < input.from || start > input.to)
      continue;
    const deadline = russianDate(until || "")?.start;
    out.push({
      title,
      host,
      kind,
      countryCode,
      city,
      sourceUrl: origin + a[1],
      start,
      end,
      deadline: deadline <= start ? deadline : "",
      evidence: title + " " + dates + " " + where,
    });
  }
  return out;
}
function content(html) {
  const text = html.split(/<h1\b[^>]*class=["']inside_h1a["'][^>]*>/i)[1];
  if (!text) return "";
  return clean(
    text.split(
      /<p class=["']other["']|Для отправления сообщения оргкомитету/i,
    )[0],
  );
}
async function scan(input, signal, page, emit) {
  if (
    !input.countries.some((c) =>
      ["RU", "BY", "AM", "KZ", "AZ", "KG", "UZ", "TJ", "TM"].includes(c),
    )
  )
    return;
  const seen = new Set();
  for (
    let yr = Number(input.from.slice(0, 4));
    yr <= Number(input.to.slice(0, 4));
    yr++
  ) {
    const path = "/year/" + yr + "/";
    let n = 1,
      failures = 0;
    while (!signal.aborted) {
      const html = await page(origin + path + n, signal);
      const id = html.match(/href=["']\/info\/(\d+)/)?.[1];
      if (!id || seen.has(yr + ":" + id)) break;
      seen.add(yr + ":" + id);
      const rows = cards(html, input).filter((x) => !seen.has(x.sourceUrl));
      const score = (r) => matchEventTopics(r, input.topics || []).length;
      rows.sort((a, b) => score(b) - score(a));
      // Do not infer publication terms from a catalogue badge or advertisement.
      for (const r of rows) {
        if (signal.aborted) return;
        seen.add(r.sourceUrl);
        const detail = await page(r.sourceUrl, signal).catch(() => "");
        if (!detail) {
          signal.throwIfAborted();
          if (++failures >= 3) throw Error("Каталог не отвечает");
          continue;
        }
        failures = 0;
        const text = content(detail);
        if (!text || !text.includes(r.title.slice(0, 30))) continue;
        if (
          input.q?.trim() &&
          !text.toLowerCase().includes(input.q.trim().toLowerCase())
        )
          continue;
        if (
          input.topics?.length &&
          !matchEventTopics({ title: r.title, evidence: text }, input.topics)
            .length
        )
          continue;
        r.evidence = passage(text, input).slice(0, 1200);
        r.matchedTopics = matchEventTopics(
          { title: r.title, evidence: text },
          input.topics || [],
        );
        if (!signal.aborted) emit([r]);
      }
      if (
        !html.includes('href="' + path + (n + 1) + '"') &&
        !html.includes("href='" + path + (n + 1) + "'")
      )
        break;
      n++;
    }
  }
}
module.exports = { cards, scan, content };
