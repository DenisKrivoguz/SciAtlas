const test = require("node:test");
const assert = require("node:assert/strict");
const {
  sources,
  parsePage,
  stayEstimates,
  tripCity,
} = require("../desktop/stays.cjs");
const from = "2027-03-19",
  back = "2027-03-21",
  csx = [20895, "changsha", "чанша"];
const [island, ya] = sources(csx, from, back);
const offer = {
  title: "Тест",
  url:
    island.replace("changsha/", "changsha/mid1234/hotel/") + "&room=temporary",
  rate: "₽ 18,705",
  terms: "for 2 nights for 1 guest",
};
test("Stay total covers requested dates and one guest; use a stable hotel link", () => {
  const [o] = parsePage(island, [offer], from, back);
  assert.equal(o.amount, 18705);
  assert.equal(o.estimate, false);
  assert.equal(o.provider, "Островок");
  assert.ok(!o.url.includes("room="));
  assert.match(o.url, /dates=19.03.2027-21.03.2027&guests=1/);
  const [ru] = parsePage(
    island,
    [{ ...offer, rate: "8 200 ₽", terms: "за 2 ночи для 1 гостя" }],
    from,
    back,
  );
  assert.equal(ru.amount, 8200);
});
test("Reject another city, length, guest count, dates, currency and offsite links", () => {
  for (const patch of [
    { terms: "за 1 ночь" },
    { rate: "$ 80" },
    { url: offer.url.replace("changsha", "beijing") },
    { url: offer.url.replace("19.03", "18.03") },
    { url: offer.url.replace("guests=1", "guests=2") },
    { url: offer.url.replace("ostrovok.ru", "ostrovok.ru.invalid") },
  ])
    assert.deepEqual(
      parsePage(island, [{ ...offer, ...patch }], from, back),
      [],
    );
});
test("Russian providers: nightly rates remain estimates, and only direct cards qualify", () => {
  const oz = sources([213, "moskva", "москва"], from, back)[2];
  for (const [provider, path] of [
    [oz, "https://www.ozon.ru/travel/hotels/product/test-123/"],
    [ya, "https://travel.yandex.ru/hotels/changsha/test/"],
  ]) {
    const item = { title: "Test", url: path, rate: "3 500 ₽" };
    const [o] = parsePage(provider, [item, item], from, back);
    assert.equal(o.amount, 7000);
    assert.equal(o.estimate, true);
    assert.equal(o.nightly, 3500);
    assert.deepEqual(
      parsePage(provider, [{ ...item, url: provider }], from, back),
      [],
    );
  }
});
test("Fallback is scoped to the city and marked as an estimate", () => {
  const src = tripCity(csx),
    html =
      '<link rel="canonical" href="' +
      src +
      '"><a href="https://ru.trip.com/hotels/changsha-hotel-detail-1234/test/" class="Template-Grid-Hotel-Cards-hotel-card"><h3>Test</h3><div class="Template-Grid-Hotel-Cards-hotel-price">RUB 2400 <span>1 ночь</span></div></a>';
  const [o] = stayEstimates(html, src, from, back);
  assert.equal(o.amount, 4800);
  assert.equal(o.estimate, true);
  assert.ok(o.url.includes("checkout=2027-03-21"));
  assert.deepEqual(
    stayEstimates(html, tripCity([0, "beijing"]), from, back),
    [],
  );
});
