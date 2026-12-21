const test = require("node:test");
const assert = require("node:assert/strict");
const { airportAverage, estimateFlights } = require("../desktop/fares.cjs");
const { withCoach } = require("../src/tripPlan.ts");
const airport =
  "Чэнду (TFU) — Чанша (CSX) от 1 800 ₽. Для вылетов в течение следующих 30 дней не более чем с одной пересадкой средняя цена билета в одну сторону из Чэнду в Чанша составляет 8 922 ₽.";
const make = () => ({
  parts: [
    { category: "Поезд", amount: 2000, fares: { Плацкарт: 2000, Купе: 3500 } },
    {
      category: "Самолёт",
      from: 35,
      to: 213,
      fromCity: "Краснодар",
      toCity: "Москва",
      startStation: 9623123,
      endStation: 9600213,
    },
    {
      category: "Самолёт",
      from: 213,
      to: 20897,
      fromCity: "Москва",
      toCity: "Чэнду",
      startStation: 9600213,
      endStation: 9878677,
      amount: 30000,
    },
    {
      category: "Самолёт",
      from: 20897,
      to: 20895,
      fromCity: "Чэнду",
      toCity: "Чанша",
      startStation: 9878677,
      endStation: 9632063,
    },
  ],
});
test("Use a one-way average for the correct pair of airports, never minimum or reverse", () => {
  assert.equal(airportAverage(airport, "tfu", "csx"), 8922);
  assert.equal(airportAverage(airport, "csx", "tfu"), undefined);
  assert.equal(
    airportAverage(
      airport.replace("в одну сторону", "туда и обратно"),
      "tfu",
      "csx",
    ),
    undefined,
  );
  assert.equal(
    airportAverage(airport.replace("8 922 ₽", "8 922 ¥"), "tfu", "csx"),
    undefined,
  );
});
test("Mixed trains and flights use segment prices only, share requests, recalculate with coach", async () => {
  const rows = [make(), make()],
    seen = [];
  await estimateFlights(
    rows,
    new AbortController().signal,
    undefined,
    async (u) => {
      seen.push(u);
      if (u.endsWith("krr/mow"))
        return "Краснодар — Москва 7 700 ₽ Средняя цена авиабилетов";
      if (u.endsWith("airport-tfu-csx/")) return airport;
      throw Error("not available");
    },
  );
  assert.equal(new Set(seen).size, seen.length);
  assert.equal(seen.length, 3);
  for (const r of rows) {
    assert.equal(r.parts[2].amount, 30000);
    assert.equal(r.parts[2].estimate, undefined);
    assert.equal(r.parts[3].priceSource, "Trip.com");
    assert.equal(r.parts[1].priceSource, "Авиасейлс");
    assert.equal(r.amount, 48622);
    assert.equal(r.estimate, true);
    assert.equal(withCoach(r, ["Купе"]).amount, 50122);
  }
});
test("Unavailable route keeps known segments without pretending the price is complete", async () => {
  const r = make();
  await estimateFlights(
    [r],
    new AbortController().signal,
    undefined,
    async (u) =>
      u.endsWith("krr/mow")
        ? "Краснодар — Москва 7 700 ₽ Средняя цена авиабилетов"
        : "",
  );
  assert.equal(r.parts[1].amount, 7700);
  assert.equal(r.parts[3].amount, undefined);
  assert.equal(r.amount, undefined);
  assert.equal(withCoach(r, ["Плацкарт"]).amount, undefined);
});
test("Known airline quotes are never replaced", async () => {
  const r = make().parts[2];
  let requests = 0;
  await estimateFlights(
    [r],
    new AbortController().signal,
    undefined,
    async () => requests++,
  );
  assert.equal(requests, 0);
  assert.equal(r.amount, 30000);
});
