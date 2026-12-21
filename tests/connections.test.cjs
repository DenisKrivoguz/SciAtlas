const test = require("node:test");
const assert = require("node:assert/strict");
const { timetable, find } = require("../desktop/travel.cjs");
const { combine } = require("../desktop/fares.cjs");
const { resolveCity } = require("../desktop/places.cjs");
const { withCoach } = require("../src/tripPlan.ts");
const station = (id, title, timezone) => ({
  id,
  title,
  settlement: { id, title },
  timezone,
});
const m = station(213, "Москва", "Europe/Moscow"),
  p = station(10590, "Пекин", "Asia/Shanghai"),
  c = station(20895, "Чанша", "Asia/Shanghai");
function segment(from, to, dep, arr, number, price) {
  return {
    transport: { code: "plane" },
    stationFrom: from,
    stationTo: to,
    departure: dep,
    arrival: arr,
    number,
    tariffs: {
      classes: { economy: { price: { value: price, currency: "RUB" } } },
    },
  };
}
const air = [
  segment(m, p, "2027-03-20T14:25:00Z", "2027-03-20T21:45:00Z", "A1", 10000),
  segment(p, c, "2027-03-21T00:25:00Z", "2027-03-21T03:10:00Z", "A2", 5000),
];
const read = (legs, transfer = true, bag = false) =>
  timetable(
    JSON.stringify({ segments: [{ isTransfer: true, segments: legs }] }),
    "https://example.org/",
    "plane",
    "out",
    "2027-03-20",
    213,
    20895,
    80,
    transfer,
    bag,
  );
test("Connecting flights use local airport dates, verified endpoints and complete prices", () => {
  const [o] = read(air);
  assert.equal(o.via, "Пекин");
  assert.equal(o.parts[1].date, "2027-03-21");
  assert.equal(o.parts[1].times, "08:25 → 11:10");
  assert.equal(o.waits[0].wait, "2 ч 40 мин");
  assert.equal(o.amount, 15000);
  assert.equal(read(air, true, true)[0].amount, undefined);
  assert.equal(
    read([air[0], { ...air[1], tariffs: null }])[0].amount,
    undefined,
  );
  assert.deepEqual(read(air, false), []);
  for (const change of [
    { stationFrom: m },
    { stationTo: p },
    { isGone: true },
    { departure: air[0].departure },
    { number: null },
    { stationFrom: { ...p, id: 42 } },
  ])
    assert.deepEqual(read([air[0], { ...air[1], ...change }]), []);
});
test("A night train connects to both flights with the right coach and wait times", () => {
  const train = {
    category: "Поезд",
    leg: "out",
    number: "1",
    from: 39,
    to: 213,
    departure: "2027-03-19T13:15:00+03:00",
    arrival: "2027-03-20T11:25:00+03:00",
    date: "2027-03-19",
    amount: 1000,
    fares: { Купе: 2500 },
  };
  const [result] = combine([train], read(air), 213, "Москва");
  assert.equal(result.parts.length, 3);
  assert.equal(result.via, "Москва → Пекин");
  assert.deepEqual(
    result.waits.map((x) => x.wait),
    ["6 ч", "2 ч 40 мин"],
  );
  assert.equal(withCoach(result, ["Купе"]).amount, 17500);
  assert.equal(result.times, "13:15 → 11:10 · 21.03.2027");
});
test("Past trips do not contact providers and a failed directory is not an unknown town", async (t) => {
  let n = 0;
  t.mock.method(globalThis, "fetch", async () => {
    n++;
    throw Error("offline");
  });
  await assert.rejects(
    find(
      {
        from: "Ростов-на-Дону",
        to: "Гуанчжоу",
        depart: "2000-12-17",
        back: "2000-12-18",
        plane: true,
      },
      new AbortController().signal,
    ),
    /прошла/,
  );
  assert.equal(n, 0);
  await assert.rejects(
    resolveCity("Мирный", () => [], globalThis.fetch),
    /Справочник городов недоступен/,
  );
});
test("Rostov to Changsha via Moscow checks the flight the day after the train", async (t) => {
  let queries = [];
  const train = {
    number: "1",
    transport: { code: "train" },
    stationFrom: { settlementId: 39 },
    stationTo: { settlementId: 213 },
    departureLocalDt: "2027-03-19T13:15:00+03:00",
    arrivalLocalDt: "2027-03-20T11:25:00+03:00",
    duration: 79800,
  };
  t.mock.method(globalThis, "fetch", async (u) => {
    queries.push(u);
    const segments = u.includes("fromId=c39&toId=c213&when=2027-03-19")
      ? [train]
      : u.includes("fromId=c213&toId=c20895&when=2027-03-20")
        ? [{ isTransfer: true, segments: air }]
        : [];
    return Response.json({ segments });
  });
  const [route] = await find(
    {
      from: "Ростов-на-Дону",
      to: "Чанша",
      depart: "2027-03-19",
      back: "2027-03-21",
      train: true,
      plane: true,
    },
    new AbortController().signal,
  );
  assert.equal(route.via, "Москва → Пекин");
  assert.equal(route.amount, undefined);
  assert.ok(!queries.some((u) => u.includes("all_suggests")));
});
