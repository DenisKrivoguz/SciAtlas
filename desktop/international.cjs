const { decodeHtml: d } = require("./profiles.cjs");
const { facts, materials } = require("./facts.cjs");
const { matchEventTopics } = require("./catalog.cjs");
const langs = new Intl.DisplayNames("en", { type: "region" });
const sources = [
  ["AM", "https://www.ysu.am/en/conferences", "YSU"],
  ["KZ", "https://uranconference.kz/ru", "Казатомпром"],
  ["KZ", "https://iness.kz/ru/iness-2027-3/", "Nazarbayev University"],
  [
    "KZ",
    "https://ieconom.kz/index.php/conference-75-2027/",
    "Институт экономики КН МНВО РК",
  ],
  ["KZ", "https://decai.almau.edu.kz/", "AlmaU"],
  ["UZ", "https://set.tstu.uz/", "Tashkent State Transport University"],
  [
    "VN",
    "https://scitechhub.uef.edu.vn/icdid2027",
    "University of Economics and Finance",
  ],
  ["CN", "https://www.icdip.org/", "ICDIP"],
];
function date(s) {
  const n = Date.parse(s + " UTC");
  return isFinite(n) ? new Date(n).toISOString().slice(0, 10) : "";
}
function parse(html, sourceUrl, organizer, code, input) {
  const out = [];
  const push = (
    title,
    start,
    end,
    city,
    text,
    url = sourceUrl,
    countryCode = code,
    kind = "Конференция",
  ) => {
    if (
      !start ||
      start > input.to ||
      (end || start) < input.from ||
      !title ||
      !countryCode ||
      !input.countries.includes(countryCode)
    )
      return;
    const row = {
      title,
      start,
      end,
      city,
      kind,
      countryCode,
      organizer,
      sourceUrl: url,
      evidence: text.slice(0, 520),
      ...facts(text),
    };
    row.matchedTopics = matchEventTopics(
      { ...row, evidence: text },
      input.topics || [],
    );
    if (
      (input.topics?.length && !row.matchedTopics.length) ||
      (input.q &&
        ![title, text]
          .join(" ")
          .toLowerCase()
          .includes(input.q.trim().toLowerCase()))
    )
      return;
    if (
      input.type &&
      input.type !== "Все форматы" &&
      input.type !== (kind === "Симпозиум" ? "Симпозиумы" : "Конференции")
    )
      return;
    out.push(row);
  };
  if (organizer === "YSU") {
    for (const [, path, chunk] of html.matchAll(
      /<a href="(\/en\/conference\/\d+)"[^>]*>([\s\S]*?)<\/a>/g,
    )) {
      const title = d(chunk.match(/item1[^>]*>([^<]+)/)?.[1]),
        start = chunk.match(/datetime="(\d{4}-\d\d-\d\d)/)?.[1],
        text = d(chunk);
      const m = text.match(
        /([A-Z][a-z]+) (\d{1,2})\s*(?:[–-]|to)\s*(?:([A-Z][a-z]+) )?(\d{1,2}), (20\d\d)/,
      );
      const range = text.match(
        /(\d{1,2})\s*[-–—]\s*(\d{1,2})\s+([a-z]+),?\s+(20\d\d)/i,
      );
      const end =
        chunk.match(/datetime="(\d{4}-\d\d-\d\d)/g)?.[1]?.slice(10) ||
        (range
          ? date([range[2], range[3], range[4]].join(" "))
          : m
            ? date([m[3] || m[1], m[4], m[5]].join(" "))
            : "");
      push(title, start, end, "Ереван", text, new URL(path, sourceUrl).href);
    }
  } else if (organizer === "IAHR") {
    for (const [, url, name, range, where] of html.matchAll(
      /<a href="(https:\/\/[^"]+)" class="ce-item-title[^>]*>([^<]+)<\/a>\s*<p[^>]*>[^]*?<\/i>\s*([^<]+)<\/p>\s*<p[^>]*>[^]*?<\/i>\s*([^<]+)/g,
    )) {
      const [a, b] = range.trim().split(" - "),
        [city, country] = where.trim().split(", ");
      if (!country || !/conference|symposium/i.test(name)) continue;
      push(
        d(name),
        date(a),
        date(b),
        city,
        d(name) + " Hydrology",
        url,
        input.countries.find((c) => langs.of(c) === country),
        /symposium/i.test(name) ? "Симпозиум" : "Конференция",
      );
    }
  } else if (organizer === "ISPRS") {
    for (const [, tr] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const m = tr.match(
        /<strong>(\d{1,2})-(\d{1,2}) (\w+) (20\d\d)<\/strong>[^]*?<br \/>((?:[^<]){1,55}), <span class='uppercase'>([^<]+)<\/span>[^]*?<strong>([^<]+)<\/strong>/,
      );
      if (!m) continue;
      const [, a, b, month, year, city, country, title] = m;
      const url =
        tr.match(/href='(https:\/\/[^']+)'[^>]*>website/)?.[1] || sourceUrl;
      push(
        d(title),
        date([a, month, year].join(" ")),
        date([b, month, year].join(" ")),
        city,
        d(tr),
        url,
        input.countries.find((c) => langs.of(c) === country),
      );
    }
  } else {
    const t = d(html).slice(0, 10000),
      title = d(html.match(/<title[^>]*>([^<]+)/i)?.[1]);
    let m;
    if (code === "KZ" && /Алматы/i.test(t) && organizer !== "AlmaU") {
      const stamp = t.match(
        /(?:[сС] |состоится |ДАТА )(\d{1,2})(?:(?: по |[–—-])(\d{1,2}))? ([а-я]+) (20\d\d) год/,
      );
      const name =
        t.match(/конференция «\s*([^»]{12,160})\s*»/i)?.[1]?.trim() ||
        t
          .match(/Международной конференции (по [^(]+\(INESS-20\d\d\))/i)?.[1]
          ?.replace(/^по /, "Конференция по ") ||
        t.match(
          /Международная конференция (.{10,140}?) Международная научно/i,
        )?.[1];
      if (stamp && name) {
        const month =
          "января февраля марта апреля мая июня июля августа сентября октября ноября декабря"
            .split(" ")
            .indexOf(stamp[3]) + 1;
        const iso = (n) =>
          [stamp[4], String(month).padStart(2, "0"), n.padStart(2, "0")].join(
            "-",
          );
        if (month)
          push(name, iso(stamp[1]), stamp[2] ? iso(stamp[2]) : "", "Алматы", t);
      }
    }
    if (
      code === "KZ" &&
      (m = t.match(/Алматы, Казахстан · (\d+) ([а-я]+) (20\d\d)/i))
    ) {
      const months =
        "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(
          " ",
        );
      push(
        title,
        date([m[1], months.indexOf(m[2]) + 1, m[3]].reverse().join("/")),
        "",
        "Алматы",
        t,
      );
    }
    if (
      code === "UZ" &&
      (m = t.match(/(\d+)[-–](\d+) (\w+ 20\d\d) · Tashkent, Uzbekistan/i))
    )
      push(
        title,
        date(m[1] + " " + m[3]),
        date(m[2] + " " + m[3]),
        "Ташкент",
        t,
      );
    if (
      code === "VN" &&
      (m = t.match(/(\d+ \w+ 20\d\d) in Ho Chi Minh City, Vietnam/i))
    )
      push(title, date(m[1]), "", "Хошимин", t);
    if (
      code === "CN" &&
      (m = t.match(/(\w+) (\d+)[-–](\d+), (20\d\d) \| Beijing, China/i))
    )
      push(
        title,
        date(m[1] + " " + m[2] + " " + m[4]),
        date(m[1] + " " + m[3] + " " + m[4]),
        "Пекин",
        t,
      );
    if (out[0])
      out[0].informationLetterUrl = materials(html, sourceUrl).find(
        (x) => x.title === "Информационное письмо",
      )?.url;
  }
  return out;
}
async function international(input, signal, page, accept) {
  if (!input.countries.length) return;
  const list = sources.filter(([c]) => input.countries.includes(c));
  list.push(["", "https://www.iahr.org/index/events", "IAHR"]);
  for (
    let year = Number(input.from.slice(0, 4));
    year <=
    Math.min(Number(input.to.slice(0, 4)), Number(input.from.slice(0, 4)) + 5);
    year++
  )
    list.push([
      "",
      "https://www.isprs.org/calendar/" + year + ".aspx",
      "ISPRS",
    ]);
  await Promise.allSettled(
    list.map(async ([code, url, org]) =>
      accept(parse(await page(url, signal), url, org, code, input)),
    ),
  );
}
module.exports = { parse, international, sources };
