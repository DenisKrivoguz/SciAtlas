const test = require("node:test"),
  assert = require("node:assert/strict");
const { trainData, airAverage, combine } = require("../desktop/fares.cjs");
const { offers, find } = require("../desktop/travel.cjs");
const { readCall } = require("../desktop/ministry.cjs");
const { updatePlan, nextCheck, params } = require("../src/tripPlan.ts");
const date = "2027-01-26";
test("Train fare includes fee and only matches available seats, route, departure and date", () => {
  const a = { translit: "rostov-na-donu" },
    b = { translit: "moskva" };
  const trip = {
    passengerFromStation: a,
    passengerToStation: b,
    localDepartureDate: date + "T12:31:00",
    number: "002А",
    displayNumber: "001*А",
    cars: [
      { type: 0, totalMinTariff: 3800.5, places: { totalCount: 1 } },
      { type: 0, totalMinTariff: 3900, places: { totalCount: 3 } },
      { type: 1, totalMinTariff: 9200, places: { totalCount: 2 } },
      { type: 4, totalMinTariff: 3999, places: { totalCount: 2 } },
      { totalMinTariff: 400, places: { totalCount: 0 } },
      { totalMinTariff: 240, isPreOrder: true, places: { totalCount: 1 } },
    ],
  };
  const state = {
    trainsPage: { trains: [trip] },
    bestPrices: {
      departureBestPrices: {
        fromStation: a,
        toStation: b,
        prices: [100, 3000, 3500, 4000].map((price, i) => ({
          departureDate: "2026-12-1" + (i + 5),
          price,
          fee: 200,
        })),
      },
    },
  };
  const html =
    "var appInitialState = " +
    JSON.stringify({ railwayPage: { railwayAppWidgetResponse: { state } } }) +
    ";";
  const read = (day, from = a.translit) =>
    trainData(html, from, b.translit, day, "2026-12-16");
  assert.equal(read(date).prices.get("001А/12:31"), 3800.5);
  assert.equal(read(date).prices.get("002А/12:10"), undefined);
  assert.deepEqual(read(date).byClass.get("002А/12:31"), {
    Плацкарт: 3999,
    Купе: 3800.5,
    СВ: 9200,
  });
  assert.equal(read("2027-07-14").classEstimates.Купе, 3801);
  assert.equal(read("2027-02-20").prices.size, 0);
  assert.equal(read("2027-02-20").estimate, 3700);
  assert.equal(read(date, "another").estimate, undefined);
  assert.deepEqual(trainData("var appInitialState = window.alert()"), {});
});
test("Use directional average only, never confuse a cheap ad with a flight quote", () => {
  const h =
    "Краснодар — Москва от 2 000 ₽ <span>8 171 ₽</span> Средняя цена авиабилетов";
  assert.equal(airAverage(h, "краснодар", "москва"), 8171);
  assert.equal(airAverage(h, "москва", "краснодар"), undefined);
  assert.equal(
    airAverage(h.split("Средняя")[0], "краснодар", "москва"),
    undefined,
  );
});
test("Station-airport connections need matching cities and a 4–10 hour transfer, both prices for total", () => {
  const a = {
    leg: "out",
    to: 35,
    category: "Поезд",
    times: "03:00 → 06:00",
    amount: 1100,
    departure: date + "T03:00:00+03:00",
    arrival: date + "T06:00:00+03:00",
  };
  const b = {
    leg: "out",
    from: 35,
    category: "Самолёт",
    times: "10:00 → 14:30",
    estimate: true,
    amount: 6000,
    departure: date + "T10:00:00+03:00",
    arrival: date + "T14:30:00+03:00",
  };
  const via = (change) => combine([a], [{ ...b, ...change }], 35);
  assert.equal(via({})[0].amount, 7100);
  assert.equal(via({})[0].estimate, true);
  assert.equal(via({})[0].wait, "4 ч");
  assert.equal(via({ amount: undefined })[0].amount, undefined);
  for (const change of [
    { from: 2 },
    { leg: "back" },
    { category: "Поезд" },
    { departure: date + "T09:59:00+03:00" },
    { departure: date + "T17:00:00+03:00" },
  ])
    assert.equal(via(change).length, 0);
});
test("Direct-only search omits transfer calls and empty sources never fabricate prices", async (t) => {
  let requests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(url);
    return new Response('{"segments":[]}');
  });
  const f = {
    from: "Ростов-на-Дону",
    to: "Москва",
    plane: true,
    train: true,
    direct: true,
    depart: date,
    back: "2027-01-29",
  };
  assert.deepEqual(await find(f, AbortSignal.timeout(2000)), []);
  assert.equal(requests.length, 4);
  await find(
    { ...f, direct: false, mixed: false, via: "Краснодар" },
    AbortSignal.timeout(2000),
  );
  assert.equal(requests.length, 8);
  await find({ ...f, direct: false }, AbortSignal.timeout(2000));
  // An empty first leg must not trigger timetable and price lookups for the next one.
  assert.equal(requests.filter((u) => u.includes("c35")).length, 2);
  assert.ok(requests.some((u) => u.includes("fromId=c39&toId=c35")));
  assert.ok(requests.some((u) => u.includes("fromId=c213&toId=c35")));
});
test("A numeric substring in a different fare is not a valid quote", () => {
  const o = {
    leg: "out",
    category: "Поезд",
    title: "013",
    times: "17:30",
    date,
    url: "https://example.com/rail",
    quote: "18 000 ₽",
    rub: 8000,
  };
  assert.equal(
    offers({ options: [o] }, { depart: date, train: true }).length,
    0,
  );
});
test("Refresh retains selection and manual checks across a fare change, flags lost trains and respects opt-in", () => {
  const t = {
    from: "Казань",
    to: "Москва",
    depart: date,
    back: "2027-01-29",
    watch: true,
  };
  const key = JSON.stringify(params(t)),
    row = {
      leg: "out",
      title: "013",
      url: "https://example.com/rail",
      amount: 1000,
    };
  let p = updatePlan(null, key, [row]);
  p.selected.out = p.options[0].id;
  p.done.a = true;
  p.checked = "2026-09-10T12:00:00Z";
  assert.equal(nextCheck({ ...t, plan: p }), "2026-11-27");
  assert.equal(nextCheck({ ...t, plan: p, watch: false }), "");
  assert.equal(nextCheck({ ...t, plan: p, to: "Самара" }), "");
  let q = updatePlan(p, key, [{ ...row, amount: 2000 }]);
  assert.equal(q.options.length, 1);
  assert.equal(q.options[0].amount, 2000);
  assert.equal(q.selected.out, q.options[0].id);
  assert.equal(q.done.a, true);
  assert.equal(
    updatePlan(q, key, [{ ...row, title: "another" }]).options.find(
      (v) => v.title === "013",
    ).stale,
    true,
  );
  assert.equal(updatePlan(q, key, [], true).options[0].amount, 2000);
});
test("Ministry deadline comes from the call, respects the year, topics and multiple ambiguous deadlines", () => {
  const page =
    '<article class="post"><h1>Грант на исследования климата</h1><span class="post-date-day">5 марта 2026</span><div class="post-body"><p>Заявки принимаются <b>до 13 апреля</b></p></div></article>';
  const input = { from: "2026-01-01", to: "2026-12-31", topics: [] };
  const read = (html, params = {}) =>
    readCall(html, "https://minobrnauki.gov.ru/grants/grants/?ELEMENT_ID=1", {
      ...input,
      ...params,
    });
  assert.equal(read(page).deadline, "2026-04-13");
  assert.equal(read(page, { from: "2027-01-01" }), undefined);
  assert.equal(read(page, { topics: ["Астрономия"] }), undefined);
  assert.equal(read(page.replace("13 апреля", "31 апреля")), undefined);
  assert.equal(
    read(page.replace("</article>", "Заявки принимаются до 3 мая</article>")),
    undefined,
  );
});
test("Coach filtering and totals include the correct flight, in either order", () => {
  const { withCoach } = require("../src/tripPlan.ts");
  const t = {
    category: "Поезд",
    fares: { Плацкарт: 1500, Купе: 2400, СВ: 5300 },
    amount: 1500,
  };
  const f = { category: "Самолёт", amount: 8000 };
  assert.equal(withCoach(t, ["Купе", "СВ"]).amount, 2400);
  assert.equal(withCoach(t, ["Люкс"]), null);
  assert.equal(withCoach({ ...t, fares: null }, ["СВ"]), null);
  assert.equal(withCoach(f, ["Купе"]), f);
  for (const parts of [
    [t, f],
    [f, t],
  ]) {
    const o = withCoach({ parts }, [], "СВ");
    assert.equal(o.amount, 13300);
    assert.equal(o.parts.find((x) => x.category === "Поезд").coach, "СВ");
    assert.equal(t.amount, 1500);
  }
  assert.equal(
    withCoach({ parts: [t, { category: "Самолёт" }] }, ["СВ"]).amount,
    undefined,
  );
});
test("AI class requires a distinct coach name and a single fare in the quote", () => {
  const train = {
    leg: "out",
    category: "Поезд",
    title: "123",
    times: "17:30",
    date,
    url: "https://example.org/train",
    rub: 8000,
    coach: "СВ",
  };
  const fare = (quote) =>
    offers({ options: [{ ...train, quote }] }, { depart: date, train: true })[0]
      .fares;
  assert.deepEqual(fare("СВ · 8 000 ₽"), { СВ: 8000 });
  assert.equal(fare("Свободно · 8 000 ₽"), undefined);
  assert.equal(fare("СВ от 13 000 ₽, купе от 8 000 ₽"), undefined);
});
test("Direct grant calls use application deadlines, ignore closed calls outside range and isolate source failures", async () => {
  const { fundCalls } = require("../desktop/funds.cjs");
  const rn =
    '<div class="classification-table-row classification-parent-row contest-table-row"><div class="contest-name">Исследования</div><div class="contest-date"><span>до 12.02.2027 17:00</span></div><div class="contest-date">01.07.2027</div><a href="/upload/iblock/test.pdf"><span>Конкурсная документация</span></a></div>';
  const rgo =
    "Система работы с грантовыми заявками РГО<h3>Инициативные гранты</h3><h3><strong>с 5 июня 2026 года по 31 октября 2026 года</strong></h3>";
  const input = {
    countries: ["RU"],
    type: "Гранты",
    from: "2027-01-01",
    to: "2027-12-31",
  };
  const run = async (options = {}) => {
    const saved = [],
      missed = [];
    await fundCalls(
      { ...input, ...options },
      new AbortController().signal,
      async (u) => (u.includes("rscf.ru") ? rn : rgo),
      () => [],
      (rows) => saved.push(...rows),
      missed,
    );
    return { saved, missed };
  };
  const { saved, missed } = await run();
  assert.deepEqual(missed, ["Минобрнауки"]);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].deadline, "2027-02-12");
  assert.equal(saved[0].documentsUrl, "https://rscf.ru/upload/iblock/test.pdf");
  assert.equal((await run({ countries: ["AM"] })).saved.length, 0);
  assert.equal((await run({ q: "РГО" })).saved.length, 0);
  assert.equal(
    (await run({ from: "2026-01-01", to: "2026-12-31" })).saved[0].deadline,
    "2026-10-31",
  );
});

test("Mixed routes default to Rostov, honor opt-out, suppress stale transfers and support any manual hub", () => {
  const { mixedRoute } = require("../src/tripPlan.ts");
  const t = { from: "Ростов-на-Дону", to: "Москва" };
  assert.ok(mixedRoute(t));
  assert.ok(mixedRoute({ ...t, from: "Казань", to: "Rostov-on-Don" }));
  assert.ok(!mixedRoute({ ...t, from: "Ростов" }));
  assert.ok(!mixedRoute({ ...t, from: "Санкт-Петербург" }));
  const off = params({ ...t, mixed: false, via: "Сочи", airFirst: true });
  assert.equal(off.mixed, false);
  assert.equal(off.via, undefined);
  assert.equal(off.airFirst, undefined);
  assert.ok(!mixedRoute({ ...t, train: false, mixed: true }));
  assert.ok(!mixedRoute({ ...t, direct: true, mixed: true }));
  assert.equal(
    params({ ...t, from: "Казань", mixed: true, via: "Тула" }).via,
    "Тула",
  );
});
