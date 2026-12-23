const test = require("node:test");
const assert = require("node:assert/strict");
const { params, matchingPlan } = require("../src/tripPlan.ts");
const { conferenceCard } = require("../src/submission.ts");
const { resolveCity } = require("../desktop/places.cjs");
const { sources, parsePage } = require("../desktop/stays.cjs");
test("Single-day events get a night before without moving the transport date", () => {
  const t = {
    from: "Казань",
    to: "Chongqing",
    depart: "2027-01-01",
    back: "2027-01-01",
  };
  const { checkIn, ...old } = params(t);
  assert.equal(checkIn, "2026-12-31");
  assert.equal(old.depart, t.depart);
  assert.equal(params({ ...t, checkIn: "2026-12-30" }).checkIn, "2026-12-30");
  for (const patch of [
    { hotel: false },
    { fixedDeparture: true },
    { back: "2027-01-03" },
  ])
    assert.equal(params({ ...t, ...patch }).checkIn, undefined);
  const plan = {
    version: 2,
    key: JSON.stringify(old),
    options: [{ leg: "out" }, { leg: "hotel" }],
    selected: { out: "t", hotel: "h" },
  };
  const updated = matchingPlan(plan, JSON.stringify(params(t)));
  assert.deepEqual(updated.options, [{ leg: "out" }]);
  assert.deepEqual(updated.selected, { out: "t" });
  assert.ok(updated.stayPending);
  assert.equal(
    matchingPlan(plan, JSON.stringify(params({ ...t, to: "Ухань" }))),
    null,
  );
});
test("Chongqing variants and city routes from a country and slug", async () => {
  for (const q of ["重庆市", "Чонг Куинг", "Chong Qing", "Чун Цин"]) {
    const c = await resolveCity(
      q,
      (x) => (x === "чунцин" ? [22319, "chongqing", x] : [0]),
      () => assert.fail(),
    );
    assert.match(
      sources(c, "2027-03-18", "2027-03-19")[0],
      /china\/chongqing\//,
    );
  }
});
test("One night may have no numeral, but dates must match", () => {
  const a = "2027-03-18",
    b = "2027-03-19";
  const [s] = sources([22335, "wuhan", "ухань", "китай"], a, b);
  assert.match(s, /china\/wuhan\//);
  const item = {
    url: s.replace("wuhan/", "wuhan/mid1234/test/"),
    title: "Hotel",
    rate: "3 500 ₽",
  };
  for (const terms of [
    "for night for 1 guest All taxes included",
    "за ночь для 1 гостя",
  ]) {
    assert.equal(parsePage(s, [{ ...item, terms }], a, b)[0].amount, 3500);
    assert.deepEqual(parsePage(s, [{ ...item, terms }], a, "2027-03-20"), []);
  }
  assert.deepEqual(
    parsePage(s, [{ ...item, terms: "for 2 nights" }], a, b),
    [],
  );
});
test("Sharing omits private fields and URL tracking", () => {
  const item = {
    start: "2027-04-03",
    city: "Ереван",
    countryCode: "AM",
    abstractDue: "2027-02-01",
    trip: { from: "secret" },
    notes: "secret",
    source:
      "https://example.org/c?id=2&utm_campaign=test&auth_token=secret#secret",
  };
  const { text, link } = conferenceCard(item, "Наука");
  assert.match(text, /03.04.2027 · Ереван, Армения/);
  assert.equal(link, "https://example.org/c?id=2");
  assert.doesNotMatch(text, /secret|utm_/);
  assert.equal(
    conferenceCard({ ...item, source: "file:///secret" }, "Title").link,
    "",
  );
});
