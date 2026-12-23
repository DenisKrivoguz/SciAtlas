// Series are discovery points, never a source of dates or a promise of indexing.
const { decodeHtml } = require("./profiles.cjs");
const { schedule } = require("./dates.cjs");
const { publication } = require("./publication.cjs");
const { inRange } = require("./venues.cjs");
const { matchEventTopics } = require("./topicMatch.cjs");
const section = "https://ieeesiberia.org/";
function sectionPages(html) {
  const links = new Set();
  for (const [, host] of html.matchAll(
    /<a\b[^>]*\bhref=["']https:\/\/([a-z0-9-]+\.ieeesiberia\.org)\/?["']/gi,
  ))
    links.add("https://" + host.toLowerCase() + "/");
  return [...links];
}
function years(input) {
  const out = [];
  const from = Number(input.from?.slice(0, 4)),
    to = Number(input.to?.slice(0, 4));
  for (let y = from; y >= 2000 && y <= to && y <= 2099; y++) out.push(y);
  return out;
}
function sites(input) {
  return [
    ...years(input).flatMap((y) => [
      "https://neuront.etu.ru/" + y + "/en/",
      "https://scm.etu.ru/" + y + "/en/",
      "https://media-publisher.ru/en/about-weconf-" + y + "/",
    ]),
    "https://reepe.mpei.ru/IEEE/Pages/default.aspx",
    "https://smartindustrycon.ru/",
  ];
}
function parse(url, html, input) {
  const host = new URL(url).hostname;
  const text = decodeHtml(html.replace(/<!--[\s\S]*?-->/g, " "))
    .replace(/&(?:ndash|mdash);/g, "–")
    .replace(/From (\d{1,2}) to (\d{1,2}) (?=[A-Z][a-z]+ 20\d\d)/g, "$1–$2 ");
  const body =
    host === "media-publisher.ru"
      ? text.slice(
          text.search(/About WECONF 20\d\d\s+[IVX]+ INTERNATIONAL CONFERENCE/i),
        )
      : text;
  const top = body.slice(0, 1600);
  const event =
    host === "smartindustrycon.ru"
      ? schedule(body).find((d) => d.end && /дата проведения/i.test(d.quote))
      : schedule(top).find((d) => d.end);
  if (!event) return;
  const year = event.start.slice(0, 4);
  const pathYear = url.match(/(?:\/|weconf-)(20\d\d)\//)?.[1];
  if (pathYear && pathYear !== year) return;
  const pub = publication(body);
  const series = host.endsWith(".ieeesiberia.org");
  if (!(series && /\bIEEE\b/i.test(top)) && !pub.xploreStatus && !pub.ieeeRole)
    return;
  let title = "",
    city = "";
  if (series) {
    title =
      top.match(
        /\bIEEE\s+(?:(?:\d+(?:th|st|nd|rd)|[IVX]+)\s+)?(?:International |Ural-Siberian )?(?:Multi-)?Conference (?:on|of) [^➤]{5,195}?(?=\s+(?:\([A-Z]{2,12}\)|Azimut Hotel|Novosibirsk,|Altai Republic|Yekaterinburg,|\d+, Universiade))/i,
      )?.[0] || "";
    const acronym = host.split(".")[0].toUpperCase();
    if (title && top.toUpperCase().includes(acronym))
      title += " (" + acronym + ")";
    city = /Yekaterinburg/i.test(top)
      ? "Екатеринбург"
      : /Novosibirsk, Russia/i.test(top)
        ? "Новосибирск"
        : "";
    if (!city && !/Altai Republic, Russia/i.test(top)) return;
  } else if (
    host.endsWith(".etu.ru") &&
    /(?:Saint[- ]|St\. )Petersburg, Russia|Russia, Saint[- ]Petersburg/i.test(
      top,
    )
  ) {
    title = top
      .match(
        /(?:[IVX]+ )?International Conference on [^()]{4,145}\((?:NeuroNT|SCM)[’'′]?20\d\d\)/i,
      )?.[0]
      ?.replace(/(on Neural Networks and Neurotechnologies) \1/i, "$1");
    city = "Санкт-Петербург";
  } else if (
    host === "reepe.mpei.ru" &&
    /Moscow Power Engineering Institute.{0,30}Russia/i.test(top)
  ) {
    title = top.match(
      /REEPE 20\d\d International Youth Conference on [A-Za-z, ]+?Power Engineering/i,
    )?.[0];
    city = "Москва";
  } else if (host === "media-publisher.ru" && /Petersburg, Russia/i.test(top)) {
    const name = top.match(
      /Conference title:\s*20\d\d (.{8,160}?) REGISTRATION/i,
    )?.[1];
    if (name) title = name + " (WECONF)";
    city = "Санкт-Петербург";
  } else if (
    host === "smartindustrycon.ru" &&
    /Место проведения.{0,50}Сириус/i.test(body) &&
    /Индустрия 4\.0/.test(top)
  ) {
    title = "Индустрия 4.0 (SmartIndustryCon)";
    city = "Сириус";
  }
  if (!title || !inRange({ ...event, countryCode: "RU" }, input)) return;
  const evidence = body
    .split(/Publication Opportunities|Conference Fees|Organizing Committee/i)[0]
    .slice(0, 6000);
  const matchedTopics = matchEventTopics(
    { title, evidence },
    input.topics || [],
  );
  const q = input.q?.trim().toLowerCase();
  if (q && ![title, city, body].join(" ").toLowerCase().includes(q)) return;
  const proof = body.match(
    /[^.]{0,80}(?:submitted for (?:review and )?inclusion (?:in|into) (?:the )?IEEE Xplore|цифровой библиотеке ["«]?\s*IEEE Xplore)[^.]{0,70}/i,
  )?.[0];
  const full = body.match(
    /([A-Z][a-z]+ \d{1,2}, 20\d\d) Full Paper Submission/i,
  )?.[1];
  const ru = body.match(
    /последний срок приема докладов (\d{1,2} [а-яё]+ 20\d\d)/i,
  )?.[1];
  const due =
    full && Number.isFinite(Date.parse(full + " UTC"))
      ? new Date(full + " UTC").toISOString().slice(0, 10)
      : ru
        ? require("./notices.cjs").russianDate(ru)?.start
        : "";
  return {
    title,
    paperDue: due && due <= event.start ? due : "",
    kind: "Конференция",
    source: url,
    countryCode: "RU",
    city,
    place: city || "Республика Алтай",
    start: event.start,
    end: event.end,
    evidence: [
      event.quote,
      proof,
      require("./discover.cjs").passage(evidence, input),
    ]
      .filter(Boolean)
      .join(" … ")
      .slice(0, 1250),
    attendance: require("./participation.cjs").attendance(body),
    matchedTopics,
    xploreStatus: pub.xploreStatus,
    ieeeRole: pub.ieeeRole,
  };
}
async function scan(input, signal, read, accept, missed) {
  if (
    !input.countries.includes("RU") ||
    !["", "Все форматы", "Конференции"].includes(input.type || "")
  )
    return;
  const queue = sites(input);
  let answered = 0;
  const readSection = async () => {
    const pages = sectionPages(await read(section, signal).catch(() => ""));
    // The section index may be temporarily offline. Still check known series.
    const hosts = ["edm", "apeie", "usbereit", "sibircon", "piere", "csgb"].map(
      (k) => "https://" + k + ".ieeesiberia.org/",
    );
    queue.push(...new Set([...pages, ...hosts]));
  };
  const worker = async () => {
    while (queue.length && !signal.aborted) {
      const url = queue.shift();
      try {
        const html = await read(url, signal);
        if (signal.aborted) return;
        const row = parse(url, html, input);
        answered++;
        if (row) accept([row]);
      } catch {
        /* A missing edition must not stop other organisers. */
      }
    }
  };
  await Promise.all([worker(), worker(), readSection().then(worker)]);
  signal.throwIfAborted();
  if (!answered) missed.push("IEEE");
}
module.exports = { scan, parse, sectionPages };
