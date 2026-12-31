// Public calls. Dates of submission and of the conference occupy different
// fields in both feeds. Do not treat an undated call as a scheduled meeting.
const { decodeHtml } = require("./profiles.cjs");
const { relevant } = require("./venues.cjs");
const { kindOf } = require("./discover.cjs");
const ccf = "https://ccfddl.com/conference/allconf.json";
function day(s) {
  if (!/^[a-z]{3,9} \d{1,2},? 20\d{2}$/i.test(s)) return "";
  const d = new Date(s + " UTC");
  return Number.isFinite(+d) && d.getUTCDate() === Number(s.match(/\d+/)[0])
    ? d.toISOString().slice(0, 10)
    : "";
}
function easy(html, countryCode, input) {
  const out = [];
  if (!/<title>CFPs in /i.test(html)) return out;
  for (const [, body] of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cols = Array.from(
      body.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),
      (m) => m[1],
    );
    if (cols.length !== 6) continue;
    const path = cols[0].match(/href="(\/cfp\/[a-z0-9._-]+)"/i)?.[1];
    const [acronym, title, city, due, when, tags] = cols.map((c) =>
      decodeHtml(c),
    );
    const start = day(when),
      deadline = day(due);
    if (
      !path ||
      !start ||
      !title ||
      /special issue|call for chapters|journal issue|book chapters/i.test(title)
    )
      continue;
    const row = {
      title,
      city,
      countryCode,
      start,
      kind: kindOf(title) || "Конференция",
      sourceUrl: "https://easychair.org" + path,
      evidence: [acronym, title, city, when, tags].join(" · "),
      ...(deadline && deadline <= start
        ? { deadline, deadlineLabel: "Подача материалов" }
        : {}),
    };
    if (relevant(row, input)) out.push(row);
  }
  return out;
}
function computer(json, input) {
  const out = [];
  const names = new Intl.DisplayNames("en", { type: "region" });
  const codes = new Map(
    input.countries.map((c) => [names.of(c).toLowerCase(), c]),
  );
  for (const series of JSON.parse(json)) {
    if (
      typeof series?.description !== "string" ||
      !series.description ||
      !Array.isArray(series.confs)
    )
      continue;
    for (const c of series.confs) {
      if (
        !c?.place ||
        !c.link ||
        !c.date ||
        typeof c.place !== "string" ||
        typeof c.date !== "string"
      )
        continue;
      const rank = series.rank || {};
      const coreRank = /^(A\*|A|B|C)$/.test(rank.core) ? rank.core : "";
      const ccfRank = /^[ABC]$/.test(rank.ccf) ? rank.ccf : "";
      const place = c.place
        .replace(/\s*(?:\((?:hybrid|online|virtual)\)|and online)$/i, "")
        .replace(/\s*\/\s*online$/i, "")
        .split(",")
        .map((x) => x.trim());
      const name = place.pop().toLowerCase();
      const countryCode =
        codes.get(name) ||
        {
          usa: "US",
          uk: "GB",
          "viet nam": "VN",
          "republic of korea": "KR",
          "p.r. china": "CN",
        }[name];
      if (!input.countries.includes(countryCode)) continue;
      const range = c.date.match(
        /^([a-z]+) (\d{1,2})(?:\s*[-–—]\s*(?:([a-z]+) )?(\d{1,2}))?,? (20\d\d)$/i,
      );
      if (!range) continue;
      const [, a, b, d, e, y] = range,
        start = day(a + " " + b + " " + y),
        end = e ? day((d || a) + " " + e + " " + y) : "";
      if (!start || (e && !end)) continue;
      let link;
      try {
        link = new URL(c.link);
      } catch {
        continue;
      }
      if (!/^https?:$/.test(link.protocol) || link.username || link.password)
        continue;
      const title = series.description;
      const row = {
        title,
        coreRank,
        ccfRank,
        attendance: /\(hybrid\)|(?:and|\/)\s*online$/i.test(c.place)
          ? "Очно и онлайн"
          : /\((online|virtual)\)/i.test(c.place)
            ? "Онлайн"
            : "",
        kind: kindOf(title) || "Конференция",
        countryCode,
        city: place[0] || "",
        sourceUrl: link.href,
        start,
        end,
        evidence: [
          series.title,
          title,
          c.date,
          c.place,
          series.sub === "AI" ? "Artificial intelligence" : "",
          "Computer science",
        ]
          .filter(Boolean)
          .join(" · "),
        extraLinks: [{ title: "CCF DDL", url: "https://ccfddl.com/" }],
      };
      // A series may have several rounds. Preserve all dated calls.
      const valid = (value) =>
        typeof value === "string" &&
        /^20\d\d-\d\d-\d\d\b/.test(value) &&
        Number.isFinite(Date.parse(value.slice(0, 10))) &&
        value.slice(0, 10) <= start;
      row.dates = (
        Array.isArray(c.timeline) ? c.timeline.filter(Boolean) : []
      ).flatMap((t) =>
        [
          ["Аннотация", t.abstract_deadline],
          ["Полная статья", t.deadline],
        ]
          .filter(([, v]) => valid(v))
          .map(([label, v]) => ({ label, date: v.slice(0, 10) })),
      );
      if (
        relevant(
          row,
          require("./participation.cjs").expanded(row, input)
            ? { ...input, topics: [] }
            : input,
        )
      )
        out.push(row);
    }
  }
  return out;
}
async function calls(input, signal, read, accept, missed) {
  const jobs = [
    ["CCF DDL", ccf, (html) => computer(html, input)],
    ...input.countries
      .filter((c) => /^[A-Z]{2}$/.test(c))
      .map((c) => [
        "EasyChair",
        "https://easychair.org/cfp/country?cc=" + c.toLowerCase(),
        (html) => easy(html, c, input),
      ]),
  ];
  await Promise.all(
    [0, 1].map(async () => {
      while (jobs.length && !signal.aborted) {
        const [label, url, parse] = jobs.shift();
        try {
          const rows = parse(await read(url, signal));
          if (rows.length && !signal.aborted) accept(rows);
        } catch {
          if (!signal.aborted && !missed.includes(label)) missed.push(label);
        }
      }
    }),
  );
}

// Download the public index once. Never send the profile, topics or filters to CCF DDL.
let cached, loading;
async function rankIndex() {
  if (cached && Date.now() - cached.time < 15 * 60000) return cached.json;
  if (!loading)
    loading = (async () => {
      const r = await fetch(ccf, { signal: AbortSignal.timeout(14000) });
      if (!r.ok) throw Error("CCF DDL");
      const json = await r.text();
      const series = json.length <= 10000000 && JSON.parse(json);
      if (!Array.isArray(series) || !series.length) throw Error("CCF DDL");
      cached = { json, time: Date.now() };
      return json;
    })().finally(() => {
      loading = undefined;
    });
  return loading;
}
async function rankedCalls(input, read = rankIndex) {
  if (
    !["A", "A*", "ccfA", "top"].includes(input?.rank) ||
    !input.countries?.length ||
    !input.from ||
    !input.to ||
    input.from > input.to
  )
    return [];
  const json = await read();
  return computer(json, input).filter((x) =>
    require("./participation.cjs").ranked(x, input.rank),
  );
}
module.exports = { calls, computer, easy, rankedCalls };
