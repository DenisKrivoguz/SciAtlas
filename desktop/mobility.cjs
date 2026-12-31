const { decodeHtml } = require("./profiles.cjs");
const { schedule } = require("./dates.cjs");
const { completed } = require("./webstream.cjs");
const { types, fitsMobility } = require("./mobilityRules.cjs");
const day = (text) => schedule(text)[0]?.start || "";
const msu = "https://international.msu.ru/outgoing-mob-catalogue";
const edu = "https://mobility-edu.ru/";
const jinr = "https://start.jinr.ru/";
const hse = "https://internship.hse.ru/";
const oist =
  "https://www.oist.jp/admissions/research-internship/apply-research-internship";
function exchanges(html, countries) {
  const lang = new Intl.DisplayNames("en", { type: "region" });
  const rows = [];
  for (const m of html.matchAll(
    /field="li_title__(\d+)">([\s\S]{1,390}?)<\/div>\s*<div[^>]*field="li_descr__\1">([\s\S]{1,185}?)<\/div>/g,
  )) {
    const title = decodeHtml(m[2]),
      place = decodeHtml(m[3]);
    const country = place.split(",").at(-1).trim().toLowerCase();
    const countryCode = countries.find(
      (k) =>
        country === lang.of(k).toLowerCase() ||
        (
          {
            KR: ["republic of korea"],
            TR: ["turkey"],
            CN: ["pr china", "p.r. china"],
          }[k] || []
        ).includes(country),
    );
    if (!countryCode || !title || /scholarship/i.test(title)) continue;
    const block = html
      .slice(0, m.index)
      .match(/id="rec(\d+)"/g)
      ?.at(-1)
      ?.match(/\d+/)?.[0];
    rows.push({
      title,
      kind: "Академический обмен",
      countryCode,
      place,
      host: title,
      eligibility:
        "Каталог для студентов МГУ. Условия отбора определяет направляющий вуз.",
      terms:
        "Партнёрская программа МГУ. Набор на выбранный семестр нужно сверить с международным отделом.",
      evidence: title + " · " + place,
      source: msu + (block ? "#!/tproduct/" + block + "-" + m[1] : ""),
    });
  }
  return rows;
}
function scholarships(html) {
  const rows = [];
  for (const m of html.matchAll(
    /href="(https:\/\/mobility-edu\.ru\/[a-z-]+)"\s+class="t-card__link"[^>]*>([\s\S]{1,400}?)<\/a>\s*<\/div>\s*<div class="t-card__descr[^>]*>([\s\S]{1,350}?)<\/div>/gi,
  )) {
    const title = decodeHtml(m[2]),
      terms = decodeHtml(m[3]),
      countryCode = {
        vietnam: "VN",
        china: "CN",
        mongolia: "MN",
        hungary: "HU",
        serbia: "RS",
      }[m[1].split("/").at(-1)];
    if (!countryCode || /заверш|закрыт|приостанов|итоги/i.test(terms)) continue;
    rows.push({
      title,
      kind: "Стипендия",
      countryCode,
      place: new Intl.DisplayNames("ru", { type: "region" }).of(countryCode),
      terms,
      evidence: title + " · " + terms,
      deadline: day(terms.match(/\d{2}\.\d{2}\.20\d\d/)?.[0] || ""),
      source: m[1],
    });
  }
  return rows;
}
async function sessions(html, page, signal) {
  const rows = [];
  for (const block of html.split(/class="card-body"/).slice(1)) {
    const ref = block.match(/href="(\?session_id=\d+)"/)?.[1];
    const text = decodeHtml(block.split("View session")[0]);
    const d = text.match(
      /(Summer|Winter) Session (20\d\d) (\d+ \w+) [-–] (\d+ \w+), (20\d\d) Status:\s*(.+)/i,
    );
    if (
      !ref ||
      !d ||
      d[2] !== d[5] ||
      /finished|published|closed|ended/i.test(d[6])
    )
      continue;
    const source = jinr + ref;
    const detail = decodeHtml(await page(source, signal));
    if (!detail.includes(d[1] + " Session " + d[2])) continue;
    const deadline = day(
      detail.match(/Application deadline\s*:\s*(\d+ \w+, 20\d\d)/i)?.[1] || "",
    );
    const start = day(d[3] + " " + d[5]),
      end = day(d[4] + " " + d[5]);
    if (!start || !end) continue;
    rows.push({
      title:
        "START · " +
        (d[1] === "Summer" ? "Летняя" : "Зимняя") +
        " сессия ОИЯИ " +
        d[2],
      kind: "Стажировка",
      countryCode: "RU",
      host: "ОИЯИ",
      place: "Дубна",
      city: "Дубна",
      attendance: "Очно",
      source,
      start,
      end,
      deadline,
      eligibility:
        "Студенты 4–5 курса, магистранты и аспиранты первого года младше 30 лет, ранее не участвовавшие в START",
      terms: d[6].includes("Planned")
        ? "Набор запланирован"
        : "Условия сессии на сайте ОИЯИ",
      evidence: text,
    });
  }
  return rows;
}
function japan(html) {
  const rows = [];
  for (const m of decodeHtml(html).matchAll(
    /(Spring|Fall) (20\d\d) Internship (\w+ \d+, 20\d\d)[\s\S]{1,85}?Between (\w+ \d+, 20\d\d) [-–] (\w+ \d+, 20\d\d)/g,
  )) {
    const deadline = day(m[3]),
      start = day(m[4]),
      end = day(m[5]);
    if (!start || !end || !deadline || deadline > start || start > end)
      continue;
    rows.push({
      title:
        "Исследовательская стажировка OIST · " +
        (m[1] === "Fall" ? "осень" : "весна") +
        " " +
        m[2],
      kind: "Стажировка",
      source: oist,
      host: "OIST",
      countryCode: "JP",
      place: "Окинава",
      eligibility:
        "Студенты старших курсов, магистранты и выпускники бакалавриата или магистратуры. Условия для аспирантов — на сайте OIST.",
      start,
      end,
      deadline,
      evidence: m[0],
      terms:
        "Период для прохождения стажировки. Конкретные даты согласуются с лабораторией.",
    });
  }
  return rows;
}
async function discover(input, signal, page, emit, missed) {
  const countries = input.countries?.length ? input.countries : ["RU"];
  const tasks = [];
  const add = (url, kind, fn) => {
    if (!types[input.type] || types[input.type].test(kind))
      tasks.push({ url, load: async () => fn(await page(url, signal)) });
  };
  if (countries.some((c) => c !== "RU"))
    add(msu, "Академический обмен", (html) => exchanges(html, countries));
  if (countries.some((c) => ["CN", "VN", "HU", "RS", "MN"].includes(c)))
    add(edu, "Стипендия", scholarships);
  if (countries.includes("JP")) add(oist, "Стажировка", japan);
  if (countries.includes("RU")) {
    add(jinr, "Стажировка", (html) => sessions(html, page, signal));
    for (const slug of ["full_time", "digital"])
      add(hse + slug, "Стажировка", (html) => {
        const title =
            slug === "digital" ? "Цифровые стажировки" : "Очные стажировки",
          text = decodeHtml(html);
        if (
          !text.includes(title) ||
          !text.includes("Подать заявку") ||
          /при[её]м заявок (?:приостановлен|завершен)/i.test(text)
        )
          return [];
        return [
          {
            title: title + " в НИУ ВШЭ",
            source: hse + slug,
            kind: "Стажировка",
            countryCode: "RU",
            host: "НИУ ВШЭ",
            place: "Россия",
            attendance: slug === "digital" ? "Онлайн" : "Очно",
            apply: html.includes(hse + "application")
              ? hse + "application"
              : "",
            eligibility:
              "Для сотрудников и аспирантов российских вузов и научных организаций",
            terms: "Программа и сроки согласуются с руководителем стажировки.",
            evidence: text.slice(0, 320),
          },
        ];
      });
  }
  const rows = [];
  for await (const { id, failed, rows: batch } of completed(
    tasks.map((t) => t.load),
    signal,
    4,
  )) {
    if (failed) {
      missed.push(new URL(tasks[id].url).hostname);
      continue;
    }
    const keep = batch.filter((x) => fitsMobility(x, input));
    if (keep.length) {
      rows.push(...keep);
      emit(keep);
    }
  }
  return rows;
}
function queries(job, input) {
  const year = input.to?.slice(0, 4) || "",
    topic = input.q || input.topics?.slice(0, 2).join(" ") || "";
  const byType = {
    "Академические обмены": "student faculty exchange semester abroad",
    Стажировки: "research internship call for applications",
    "Научные школы": "research summer school",
    "Принимающие лаборатории": "host laboratory visiting researchers",
    Экспедиции: "research expedition field school",
    Стипендии: "research fellowship scholarship",
  };
  const local = {
    RU: "научные стажировки прием заявок",
    KZ: "академическая мобильность конкурс стажировки",
    CN: "访问学者 科研实习 国际交流 招募",
    VN: "chương trình trao đổi thực tập nghiên cứu",
    ID: "pertukaran mahasiswa magang riset",
    TR: "araştırma stajı öğrenci değişim",
    IN: "summer research internship fellowship",
  };
  const country = new Intl.DisplayNames("en", { type: "region" }).of(job.code);
  return [
    [
      country,
      byType[input.type] || "research exchange visiting scholar fellowship",
      year,
    ],
    [
      country,
      "university",
      topic,
      byType[input.type] || "research internships",
      year,
    ],
    [
      job.country,
      local[job.code] || "academic mobility visiting research",
      year,
    ],
  ].map((a) => a.filter(Boolean).join(" "));
}
module.exports = {
  discover,
  queries,
  fitsMobility,
  exchanges,
  scholarships,
  sessions,
  japan,
};
