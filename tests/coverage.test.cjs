const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { facts, inspect } = require("../desktop/facts.cjs");
const { queries } = require("../desktop/discover.cjs");
const { calendarCards, plan } = require("../desktop/search.cjs");
const { timetable, hotels, offers } = require("../desktop/travel.cjs");
const { parallel } = require("../desktop/runtime.cjs");
const { parse } = require("../desktop/international.cjs");
test("Follow announcement to event, then terms; ignore invalid URLs, loops and unrelated journal", async () => {
  const origin = "https://school.example.org";
  const pages = {
    "/": '<a href="/abc">Страница события</a><a href="javascript:evil()">Публикации</a>',
    "/abc":
      '<a href="/price">Тарифы</a><a href="/abc">Сайт конференции</a><a href="/letter">Информационное письмо</a>',
    "/price":
      "Организационный взнос – 50 Евро Организационный взнос для граждан России и Таможенного Союза – 1650 рублей.",
    "/letter":
      "Очно-дистанционный формат. Сборник индексируется в РИНЦ. Избранные статьи в журнале Scopus. 12 ноября 2027 – оплата взноса.",
  };
  const f = await inspect(
    origin + "/",
    AbortSignal.timeout(2000),
    undefined,
    [],
    async (src) => ({
      data: Buffer.from(pages[new URL(src).pathname]),
      mime: "text/html",
      src,
    }),
  );
  assert.equal(f.docs.length, 4);
  assert.equal(f.fees, "50 €\nграждан России и Таможенного Союза · 1650 ₽");
  assert.equal(f.attendance, "Очно и онлайн");
  assert.equal(f.indexing, "РИНЦ · заявлено организатором");
  assert.deepEqual(f.dates, [{ date: "2027-11-12", label: "Оплата" }]);
});
test("No false indexing promises or false conference fee", () => {
  assert.equal(facts("Стоимость участия бесплатная").fees, "Бесплатно");
  assert.equal(facts("Участие в конференции бесплатное").fees, "Бесплатно");
  assert.equal(
    facts("Предыдущий сборник индексируется в Scopus. Бесплатная экскурсия")
      .indexing,
    "",
  );
  assert.equal(
    facts("Материалы конференции не индексируются в РИНЦ.").indexing,
    "",
  );
  assert.equal(facts("Только проживание бесплатно.").fees, "");
  assert.match(
    facts("Proceedings will be submitted to Scopus").indexing,
    /подача/,
  );
});
const input = {
  group: "events",
  countries: ["RU", "KZ", "IN", "BY", "VN", "CN", "ID", "AM"],
  from: "2027-01-01",
  to: "2027-12-31",
  topics: ["ГИС"],
};
test("Each country gets first period before next period, targeted searches include calls and university domains", () => {
  const jobs = plan(input);
  assert.equal(jobs.length, 32);
  for (const j of jobs.slice(0, 8)) {
    assert.equal(j.from, input.from);
    assert.ok(queries(j, input).some((q) => q.includes("filetype:pdf")));
    assert.ok(queries(j, input).some((q) => q.includes("GIS")));
  }
  assert.equal(new Set(jobs.slice(0, 8).map((x) => x.code)).size, 8);
});
test("Geography follows venue even on Russian calendar", () => {
  const html =
    '<article class="event-card"><a class="event-card__link" href="/rus/event/12345/">ГИС</a><p class="event-card__date">1 марта 2027</p><span itemprop="org">University</span><span itemprop="addressCountry">Казахстан</span></article>';
  assert.equal(calendarCards(html, ["RU"]).length, 0);
  assert.equal(calendarCards(html, ["KZ"])[0].countryCode, "KZ");
});
test("A university calendar must match the period, topic and destination", () => {
  const html =
    '<a href="/en/conference/22"><span class="item1">GIS Conference</span><time datetime="2027-09-11">September 11 – 14, 2027</time></a>';
  const read = (opts) =>
    parse(html, "https://www.ysu.am/en/conferences", "YSU", "AM", {
      ...input,
      ...opts,
    });
  assert.equal(read({})[0].end, "2027-09-14");
  assert.equal(read({ topics: ["Химия"] }).length, 0);
  assert.equal(read({ countries: ["IN"] }).length, 0);
  assert.equal(read({ to: "2027-09-10" }).length, 0);
});
test("Date-bound schedule with no fabricated prices or executable page scripts", () => {
  const item = {
    departureLocalDt: "2027-01-20T08:00:00",
    arrivalLocalDt: "2027-01-20T10:00:00",
    duration: 7200,
    stationFrom: { title: "A", settlementId: 1 },
    stationTo: { title: "B", settlementId: 2 },
    number: "055",
    transport: { code: "train" },
  };
  const html =
    "<script>irrelevant;" + JSON.stringify({ segments: [item] }) + "</script>";
  const read = (date) =>
    timetable(html, "https://example.org/train", "train", "out", date, 1, 2);
  assert.equal(read("2027-01-20")[0].times, "08:00 → 10:00");
  assert.equal(read("2027-01-20")[0].amount, undefined);
  assert.equal(read("2027-01-21").length, 0);
});
test("Hotel offer includes room and stay dates, rejects wrong dates", () => {
  const html =
    '<meta property="og:url" content="https://101hotels.com/main/cities/moskva?in=20.01.2027&out=22.01.2027"><div itemtype="https://schema.org/Hotel"><span itemprop="name">Тест</span><a href="/main/cities/moskva/hotel.html" class="price-value-link" data-query_params="?selected_room_id=123"><span data-price-currency="RUB" data-price-value="5400"></span></a></div>';
  const read = (d) => hotels(html, d, "2027-01-22", "moskva");
  const row = read("2027-01-20")[0];
  assert.equal(row.amount, 5400);
  assert.match(row.url, /selected_room_id=123&in=20.01.2027&out=22.01.2027/);
  assert.equal(read("2027-01-19").length, 0);
});
test("Travel assistant filters out homepages, wrong dates and fares without baggage", () => {
  const o = {
    leg: "out",
    title: "T",
    date: "2027-02-02",
    times: "12:00",
    category: "Самолёт",
    url: "https://example.org/ticket",
    bag: true,
    rub: 8000,
    quote: "8 000 ₽",
  };
  const rows = offers(
    {
      options: [
        o,
        { ...o, bag: false },
        { ...o, url: "https://rzd.ru/" },
        { ...o, date: "2027-03-01" },
      ],
    },
    { plane: true, depart: o.date, bag: true },
  );
  assert.equal(rows.length, 1);
});
test("Qwen ranges finish out of order but retain the resumable prefix", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sci-range-")),
    part = path.join(dir, "m.part");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(part, "a");
  let active = 0,
    peak = 0;
  await parallel(
    { size: 8 },
    part,
    1,
    AbortSignal.timeout(3000),
    () => {},
    async (_, opts) => {
      const [lo, hi] = opts.headers.Range.slice(6).split("-").map(Number);
      peak = Math.max(peak, ++active);
      await new Promise((r) => setTimeout(r, 10 - lo));
      active--;
      return new Response("abcdefgh".slice(lo, hi + 1), {
        status: 206,
        headers: { "content-range": "bytes " + lo + "-" + hi + "/8" },
      });
    },
    2,
  );
  assert.equal(peak, 3);
  assert.equal(fs.readFileSync(part, "utf8"), "abcdefgh");
});
test("Event import preserves both translations, the source title and short host", () => {
  const { adapt } = require("../desktop/adapter.cjs");
  const { clean } = require("../desktop/engine.cjs");
  const x = {
    title: "地理信息科学大会",
    translationRu: "Конференция по геоинформатике",
    translationEn: "Geoinformatics Conference",
    source: "https://example.org/event",
    evidence: "GIS",
    hostShort: "ABC",
    venue: "University campus",
  };
  const [row] = clean({
    items: adapt({ items: [x] }, { group: "events" }, { code: "CN" }),
  });
  assert.equal(row.originalTitle, x.title);
  assert.equal(row.titleRu, x.translationRu);
  assert.equal(row.titleEn, x.translationEn);
  assert.equal(row.hostShort, "ABC");
  assert.equal(row.venue, x.venue);
});
test("Title conversion rejects mixed scripts and links masquerading as translations", () => {
  const { translations } = require("../desktop/adapter.cjs");
  assert.deepEqual(translations("Название 未知", "https://example.org"), {
    titleRu: "",
    titleEn: "",
  });
});
