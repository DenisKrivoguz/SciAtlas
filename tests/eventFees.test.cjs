const test = require("node:test");
const assert = require("node:assert/strict");
const { eventFees, parseFees } = require("../desktop/eventFees.cjs");
const { facts } = require("../desktop/facts.cjs");
const { parseRates } = require("../desktop/exchange.cjs");
const fx = {
  date: "2026-09-10",
  rates: {
    CNY: 12,
    USD: 80,
    VND: 0.003,
    KRW: 0.06,
    EUR: 90,
    AMD: 0.2,
    KZT: 0.16,
  },
};
const brief = (s, c) => eventFees(s, fx, c).brief.replace(/\s/g, " ");
test("raw fees and rate date are kept with the approximate cost", () => {
  assert.equal(brief("950 CNY"), "≈ 11 400 ₽");
  assert.equal(brief("₩100,000"), "≈ 6 000 ₽");
  assert.equal(brief("₫ 4.000.000"), "≈ 12 000 ₽");
  assert.equal(brief("4\u202f000\u202f000 донгов"), "≈ 12 000 ₽");
  assert.equal(brief("USD 1,200.50"), "≈ 96 040 ₽");
  assert.equal(brief("€ 250,50"), "≈ 22 545 ₽");
  assert.equal(brief("10 000 тенге"), "≈ 1 600 ₽");
  assert.equal(brief("¥950", "CN"), "≈ 11 400 ₽");
  assert.equal(brief("20 000 AMD"), "≈ 4 000 ₽");
  assert.equal(brief("1200 юаней"), "≈ 14 400 ₽");
  const { hint } = eventFees("Автор · 950 CNY", fx);
  assert.match(hint, /10\.09\.2026/);
  assert.match(hint, /1 CNY = 12 ₽/);
  assert.match(hint, /950 CNY/);
});
test("avoid ambiguous symbols, uncertain fees and guessing a missing exchange rate", () => {
  assert.equal(brief("¥950"), "");
  assert.equal(brief("объявят 01.12.2026"), "");
  assert.equal(eventFees("950 CNY").brief, "950 CNY");
  assert.equal(brief("Действительный взнос · 100 INR"), "100 INR");
  assert.equal(brief("0 RUB"), "Бесплатно");
  assert.equal(brief("Бесплатно"), "Бесплатно");
  assert.equal(brief("Автор · 3500 рублей"), "3 500 ₽");
  assert.equal(brief("Банкет · 50 USD"), "");
});
test("comparable ruble amounts, preserve categories and author fee", () => {
  const s =
    "Слушатели · бесплатно\nАвторы · 300 USD\nСтуденты · 150 USD\nДополнительная страница · 20 USD";
  assert.equal(brief(s), "≈ 24 000 ₽");
  assert.equal(eventFees(s, fx).rows.length, 3);
  assert.equal(
    brief(
      "Автор · До 30.11.2026 — 520 USD / 3700 CNY, после — 550 USD / 3900 CNY",
    ),
    "от 41 600 ₽",
  );
  assert.equal(brief("100–200 USD"), "от 8 000 ₽");
  assert.equal(
    brief("50 €\nграждан России и Таможенного Союза · 1650 ₽"),
    "1 650 ₽",
  );
  assert.deepEqual(parseFees("Участие 12.11.2027, приём до 20 июня 2027"), []);
});
test("publication fee extraction and CB nominal align", () => {
  const vn = parseRates(
    '<ValCurs Date="10.09.2026"><Valute><CharCode>VND</CharCode><Nominal>10000</Nominal><Value>30,0000</Value></Valute></ValCurs>',
  );
  const s = facts("Registration fee: 4.000.000 VND").fees;
  assert.equal(eventFees(s, vn).brief.replace(/\s/g, " "), "≈ 12 000 ₽");
  assert.equal(
    brief(facts("Регистрационный взнос — 100,000 KRW").fees),
    "≈ 6 000 ₽",
  );
  assert.equal(brief(facts("Conference fee: USD 250").fees), "≈ 20 000 ₽");
});
