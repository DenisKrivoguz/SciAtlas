const test = require("node:test");
const assert = require("node:assert/strict");
const d = require("../desktop/decision.cjs");
const { attendance } = require("../desktop/participation.cjs");
const { topicQueries } = require("../desktop/webstream.cjs");
const { fitsMobility } = require("../desktop/mobilityRules.cjs");
const news = require("../desktop/scienceNews.cjs");
const engine = require("../desktop/engine.cjs");
const control = () => new AbortController().signal;
test("Online forms, video streams and attendance of listeners do not grant remote speaker rights", () => {
  for (const terms of [
    "Регистрация онлайн. Онлайн-трансляция",
    "Выступить онлайн нельзя",
    "Онлайн-выступления не допускаются",
    "Без очного участия",
  ])
    assert.deepEqual(
      d.authorModes({ terms, attendance: attendance(terms) }),
      [],
      terms,
    );
  assert.deepEqual(
    d.authorModes({
      attendance: "Гибридный",
      modeQuote: "Онлайн только для слушателей.",
    }),
    ["очно"],
  );
  assert.deepEqual(
    d.authorModes({
      attendance: "Гибридный",
      terms: "Онлайн-доклады возможны",
    }),
    ["очно", "онлайн"],
  );
  assert.deepEqual(
    d.authorModes({ terms: "Публикация тезисов без выступления" }),
    ["заочно"],
  );
  assert.deepEqual(
    d.authorModes({ attendance: "Заочно", terms: "Presentation is mandatory" }),
    [],
  );
  assert.equal(
    d.verification({
      attendance: "Заочно",
      terms: "Выступление обязательно",
    })[0].label,
    "Расхождение",
  );
});
test("Per-mode fees never use the listener rate, charge twice or mistake an unknown for zero", () => {
  const x = {
    attendance: "Очно и онлайн и заочно",
    fees: "Очно 5000 руб.; Онлайн 1000 руб.; Слушатель бесплатно; Заочно бесплатно",
    proceedings: { price: { value: "2000 ₽" } },
  };
  assert.deepEqual(d.tariff(x, "онлайн"), { fee: 1000, publication: 2000 });
  assert.equal(d.tariff(x, "очно").fee, 5000);
  assert.equal(
    d.tariff(
      {
        fees: "Для очных участников 2200 руб.; Для заочных участников 500 руб.",
      },
      "заочно",
    ).fee,
    500,
  );
  assert.deepEqual(
    require("../desktop/eventFees.cjs")
      .eventFees(x.fees)
      .rows.map((r) => r.label)
      .sort(),
    ["Очно", "Онлайн", "Заочно", "Слушатели"].sort(),
  );
  assert.equal(d.tariff(x, "заочно").fee, 0);
  assert.equal(d.fits(x, d.request("Бесплатно заочно")), false);
  x.proceedings.included = { value: "Включено" };
  assert.equal(d.fits(x, d.request("Бесплатно заочно")), true);
  assert.equal(
    d.tariff({ fees: "Слушателям бесплатно" }, "очно").fee,
    undefined,
  );
  assert.equal(
    d.tariff({ fees: "950 CNY" }, "очно", { rates: { CNY: 12 } }).fee,
    11400,
  );
});
test("A remote search retains broad sources and asks separately for each option", () => {
  const opts = { participation: "remote", topics: ["ГИС"], from: "2027-01-01" };
  const terms = topicQueries(opts, { code: "RU", country: "Россия" }, [
    "общий запрос",
  ]);
  assert.ok(terms.some((x) => x.includes("заочное")));
  assert.ok(terms.some((x) => x.includes("онлайн-доклад")));
  assert.ok(terms.includes("общий запрос"));
  const q = d.request("Хочу тезисы в России с РИНЦ без поездки");
  const x = { countryCode: "RU", indexing: "РИНЦ", attendance: "Заочно" };
  assert.ok(d.fits(x, q));
  for (const delta of [
    { countryCode: "IN" },
    { indexing: "РИНЦ планируется" },
    { attendance: "Очно" },
  ])
    assert.ok(!d.fits({ ...x, ...delta }, q));
});
test("Mobility separates recurring opportunities, deadlines and audiences", () => {
  const x = {
    kind: "Академический обмен",
    countryCode: "CN",
    title: "Университет",
    eligibility: "Для студентов МГУ",
  };
  const opts = {
    countries: ["CN"],
    from: "2027-01-01",
    to: "2027-12-31",
    type: "Академические обмены",
    audience: "Студент",
  };
  assert.ok(fitsMobility(x, opts));
  for (const delta of [
    { countries: ["RU"] },
    { datedOnly: true },
    { audience: "Преподаватель" },
    { type: "Стажировки" },
  ])
    assert.ok(!fitsMobility(x, { ...opts, ...delta }));
  assert.ok(
    !fitsMobility({ ...x, start: "2027-05-01", deadline: "2026-12-15" }, opts),
  );
});
test("Direct search emits exchange partners without an installed model", async (t) => {
  t.mock.method(
    global,
    "fetch",
    async () =>
      new Response(
        '<div field="li_title__1">Test University</div> <div field="li_descr__1">Tokyo, Japan</div>',
      ),
  );
  let n = 0;
  const input = {
    group: "mobility",
    countries: ["JP"],
    type: "Академические обмены",
    from: "2027-01-01",
    to: "2027-12-31",
  };
  const result = await engine.run(
    { mode: "search", settings: {}, input },
    control(),
    (m) => {
      n += m.items?.length || 0;
    },
  );
  assert.equal(result.items.length, 1);
  assert.equal(n, 1);
  assert.equal(result.items[0].countryCode, "JP");
  assert.equal(result.items[0].deadline, "");
});
test("Satellite fallback without the main site, no invented next-year edition", async (t) => {
  const href =
    "https://xn--80aa3ak5a.xn--p1ai/news/sputnik-vi-kongressa-molodykh-uchenykh/";
  t.mock.method(global, "fetch", async (u) => {
    if (u === news.index)
      return new Response(
        "<loc>" + href + "</loc><lastmod>2026-09-10</lastmod>",
      );
    if (u !== href) throw Error("offline");
    return new Response(
      "<h1>Мероприятие-спутник Конгресса молодых ученых</h1><time>10 сентября 2026</time>С 29 сентября по 1 октября в Ростове-на-Дону состоится мероприятие-спутник VI Конгресса молодых ученых.",
    );
  });
  for (const year of [2026, 2027]) {
    const rows = [];
    await engine.directStream(
      {
        group: "events",
        visitors: true,
        q: "КМУ",
        type: "Спутник",
        countries: ["RU"],
        from: year + "-01-01",
        to: year + "-12-31",
      },
      control(),
      rows,
      [],
      () => {},
    );
    assert.equal(rows.length, year === 2026 ? 1 : 0);
    if (rows.length) {
      assert.equal(rows[0].city, "Ростов-на-Дону");
      assert.equal(rows[0].end, "2026-10-01");
    }
  }
});
