// Direct conference indexes. Use the date and affiliation of the venue, never
// the submission date or the country of the website's top-level domain.
const { decodeHtml } = require("./profiles.cjs");
const {
  eventCountryCode,
  matchEventTopics,
  fitsResearchAudience,
} = require("./catalog.cjs");
const { kindOf } = require("./discover.cjs");
const spbu = "https://events.spbu.ru/";
function day(s) {
  if (typeof s !== "string" && typeof s !== "number") return "";
  if (/^\d{4}-\d\d-\d\d(?:T|$)/.test(s)) return s.slice(0, 10);
  if (!/^\d{13}$/.test(s) && !/^[a-z]{3,9} \d{1,2},? 20\d\d$/i.test(s))
    return "";
  const d = /^\d{13}$/.test(s) ? new Date(Number(s)) : new Date(s + " UTC");
  return Number.isFinite(+d) ? d.toISOString().slice(0, 10) : "";
}
function inRange(row, input) {
  const valid = (s) =>
    /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s);
  return (
    valid(row.start) &&
    (!row.end || (valid(row.end) && row.end >= row.start)) &&
    input.countries.includes(row.countryCode) &&
    row.start <= input.to &&
    (row.end || row.start) >= input.from
  );
}
function relevant(row, input) {
  return (
    inRange(row, input) &&
    fitsResearchAudience(row) &&
    (!input.topics?.length || matchEventTopics(row, input.topics).length) &&
    (!input.q?.trim() ||
      (row.title + " " + row.evidence)
        .toLowerCase()
        .includes(input.q.trim().toLowerCase()))
  );
}
function university(html) {
  const rows = new Map();
  const months =
    "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(
      " ",
    );
  for (const [, href, text, description] of html.matchAll(
    /<a\b[^>]*href="([^"]*)"[^>]*class="t-card__link"[^>]*>([\s\S]*?)<\/a>\s*<\/div>\s*<div class="t-card__descr[^>]*>([\s\S]*?)<\/div>/gi,
  )) {
    const title = decodeHtml(text),
      date = decodeHtml(description).toLowerCase();
    const m = date.match(
      /^(\d{1,2})(?:\s+([а-я]+))?(?:\s*[-–—−]\s*(\d{1,2}))?\s+([а-я]+)\s+(20\d\d)(?:\s|$)/,
    );
    if (!m || !title) continue;
    let u;
    try {
      u = new URL(href, spbu);
    } catch {
      continue;
    }
    if (
      u.origin !== new URL(spbu).origin ||
      u.username ||
      u.password ||
      u.pathname === "/"
    )
      continue;
    u.hash = "";
    const iso = (d, month) =>
      [
        m[5],
        String(months.indexOf(month) + 1).padStart(2, "0"),
        d.padStart(2, "0"),
      ].join("-");
    const row = {
      title,
      sourceUrl: u.href,
      kind: kindOf(title),
      countryCode: "RU",
      start: iso(m[1], m[2] || m[4]),
      end: m[3] ? iso(m[3], m[4]) : "",
      evidence: title + " · " + date,
    };
    rows.set(row.sourceUrl + "|" + row.start, row);
  }
  return [...rows.values()];
}
function reviewRows(groups, input) {
  const out = [];
  const names = new Intl.DisplayNames("en", { type: "region" });
  for (const g of groups) {
    const value = (k) => g?.content?.[k]?.value;
    const title = value("title"),
      location = value("location"),
      start = day(value("start_date"));
    if (
      !start ||
      typeof title !== "string" ||
      typeof location !== "string" ||
      !title.trim()
    )
      continue;
    const parts = location.split(",").map((s) => s.trim());
    const country = parts.pop();
    const countryCode =
      eventCountryCode(country) ||
      {
        usa: "US",
        uk: "GB",
        "south korea": "KR",
        "p.r. china": "CN",
        "viet nam": "VN",
      }[country.toLowerCase()] ||
      input.countries.find(
        (code) => names.of(code).toLowerCase() === country.toLowerCase(),
      );
    if (!input.countries.includes(countryCode)) continue;
    const sourceUrl =
      "https://openreview.net/group?id=" + encodeURIComponent(g.id);
    const row = {
      title,
      kind: "Конференция",
      start,
      countryCode,
      sourceUrl,
      city: parts[0] || "",
      evidence: [title, location, start].join(" · "),
    };
    if (/^https:\/\//.test(value("website"))) {
      try {
        const u = new URL(value("website"));
        if (!u.username && !u.password)
          row.extraLinks = [{ title: "Сайт конференции", url: u.href }];
      } catch {}
    }
    if (relevant(row, input)) out.push(row);
  }
  return out;
}
async function openReview(input, signal, read, accept) {
  if (input.type && !["Все форматы", "Конференции"].includes(input.type))
    return;
  const endpoint = "https://api2.openreview.net/groups?";
  const data = JSON.parse(await read(endpoint + "id=active_venues", signal));
  const members = data.groups?.[0]?.members;
  if (!Array.isArray(members)) throw Error("OpenReview");
  const ids = [
    ...new Set(
      members.filter((id) => {
        const year = id.match(/\/(20\d\d)\/Conference$/)?.[1];
        return (
          year && year >= input.from.slice(0, 4) && year <= input.to.slice(0, 4)
        );
      }),
    ),
  ];
  let missed = false;
  for (let i = 0; i < ids.length; i += 10) {
    signal.throwIfAborted();
    const batch = ids.slice(i, i + 10);
    try {
      const data = JSON.parse(
        await read(
          endpoint + "ids=" + batch.map(encodeURIComponent).join(","),
          signal,
        ),
      );
      const groups = data.groups.filter((g) => batch.includes(g.id));
      accept(reviewRows(groups, input));
    } catch {
      signal.throwIfAborted();
      missed = true;
    }
  }
  if (missed) throw Error("OpenReview");
}
module.exports = {
  openReview,
  reviewRows,
  university,
  inRange,
  relevant,
  spbu,
};
