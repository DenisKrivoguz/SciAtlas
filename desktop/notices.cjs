const { decodeHtml } = require("./profiles.cjs");
const months =
  "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(
    " ",
  );
function day(y, m, d) {
  const s = [y, String(m).padStart(2, "0"), String(d).padStart(2, "0")].join(
    "-",
  );
  return /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
    ? s
    : "";
}
function russianDate(text) {
  const m = text.match(
    /(?:^|[\s,(])(\d{1,2})(?:\s*[-–—]\s*(\d{1,2}))?\s+([а-яё]+)\s+(20\d\d)/iu,
  );
  if (!m) return;
  const n = months.indexOf(m[3].toLowerCase()) + 1;
  const start = day(m[4], n, m[1]),
    end = day(m[4], n, m[2] || m[1]);
  if (start && end >= start) return { start, end };
}
function label(t) {
  return decodeHtml(t.replace(/&(?:ndash|mdash);/gi, "–"))
    .replace(/\s+/g, " ")
    .trim();
}
function link(raw, base) {
  try {
    const u = new URL(raw.replaceAll("&amp;", "&"), base),
      root = new URL(base);
    if (
      u.hostname.replace(/^www\./, "") !==
        root.hostname.replace(/^www\./, "") ||
      u.username ||
      u.password ||
      u.port ||
      !/^https?:$/.test(u.protocol)
    )
      return;
    u.hash = "";
    u.protocol = "https:";
    return u.href;
  } catch {}
}
// Read within one heading/accordion or table row. Never attach a neighbour's PDF.
function sections(html, base) {
  const found = new Map();
  for (const part of html.split(
    /(?=<(?:h[1-6]|tr|summary)\b|<div\b[^>]{0,180}(?:accordion[_-](?:heading|header|title)|panel-title))/gi,
  )) {
    const heading = part.match(
      /^<(h[1-6]|summary|div|tr)\b[^>]*>([\s\S]{1,6000}?)<\/\1>/i,
    );
    if (!heading) continue;
    const title = label(heading[2])
      .replace(/(?:информационное письмо|скачать)$/i, "")
      .trim();
    if (
      !/конференц|симпозиум|форум|конгресс|чтения|conference|symposium|workshop|会议|大会|研讨会|hội (?:thảo|nghị)/iu.test(
        title,
      ) ||
      title.length < 16
    )
      continue;
    for (const [, raw, caption] of part.matchAll(
      /<a\b[^>]*?href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    )) {
      const url = link(raw, base);
      if (
        !url ||
        !(
          /\.pdf(?:$|\?)/i.test(url) ||
          /информационн.{1,6}письмо|会议通知|thông báo số|call for papers/i.test(
            label(caption),
          )
        )
      )
        continue;
      if (
        /програм|сборник|сертификат|шаблон|образец|template|program(?:me)?|proceedings/i.test(
          label(caption),
        )
      )
        continue;
      if (!found.has(url))
        found.set(url, {
          title: title.slice(0, 420),
          url,
          summary: label(caption),
          section: true,
        });
    }
  }
  return [...found.values()];
}
function within(title, input) {
  const range = russianDate(title);
  if (range)
    return (
      (!input.from || range.end >= input.from) &&
      (!input.to || range.start <= input.to)
    );
  const years = title.match(/\b20\d\d\b/g);
  return (
    !years ||
    years.length !== 1 ||
    ((!input.from || years[0] >= input.from.slice(0, 4)) &&
      (!input.to || years[0] <= input.to.slice(0, 4)))
  );
}
function vietnamese(title, body, source) {
  const m = body.match(
    /thời gian(?: tổ chức)?(?: dự kiến)?\s*[:：][^.;]{0,38}?(\d\d?)\/(\d\d?)\/(20\d\d)/iu,
  );
  const venue = body.match(
    /địa điểm(?: tổ chức)?\s*[:：]\s*([^.;]{6,210})/iu,
  )?.[1];
  if (!m || !venue || !/hội (?:thảo|nghị)/iu.test(title)) return;
  const city = [
    ["Hồ Chí Minh", "Хошимин"],
    ["Hà Nội", "Ханой"],
    ["Đà Nẵng", "Дананг"],
    ["Huế", "Хюэ"],
  ].find(([name]) => venue.includes(name))?.[1];
  if (!city) return;
  const start = day(m[3], m[2], m[1]);
  if (!start) return;
  const due = body.match(
    /(?:hạn nhận bài tóm tắt|hạn nộp tóm tắt)[^.;]{0,50}?(\d\d?)\/(\d\d?)\/(20\d\d)/iu,
  );
  const d = due && day(due[3], due[2], due[1]);
  return {
    title,
    source,
    start,
    city,
    venue,
    countryCode: "VN",
    kind: "Конференция",
    abstractDue: d && d <= start ? d : "",
    terms: m[0],
    evidence: title + " " + m[0] + " " + venue,
  };
}
function submissionDate(s, start) {
  for (const m of s.matchAll(
    /(?:\b|^|\s)(?:до|не позднее)\s+(\d{1,2} [а-яё]+ 20\d\d)/giu,
  )) {
    const d = russianDate(m[1])?.start;
    const before = s
      .slice(Math.max(0, m.index - 68), m.index)
      .split(/[.!?]/)
      .pop();
    const after = s.slice(m.index + m[0].length, m.index + m[0].length + 125);
    if (
      d &&
      d <= start &&
      (/заявк|регистрац|тезисами/i.test(before) ||
        /прислать.{0,86}заявк/iu.test(after))
    )
      return d;
  }
  return "";
}
module.exports = { sections, within, russianDate, vietnamese, submissionDate };
