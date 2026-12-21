// Nominal is the number of foreign units quoted by the Bank of Russia.
const endpoint = "https://www.cbr.ru/scripts/XML_daily.asp";
function parseRates(xml) {
  const match = xml.match(/<ValCurs\b[^>]*Date="(\d{2})\.(\d{2})\.(\d{4})"/);
  if (!match) throw Error("Нет даты курса");
  const date = match.slice(1).reverse().join("-");
  if (
    !Number.isFinite(Date.parse(date)) ||
    !new Date(date).toISOString().startsWith(date)
  )
    throw Error("Дата курса");
  const rates = {};
  for (const [, part] of xml.matchAll(/<Valute\b[^>]*>([\s\S]+?)<\/Valute>/g)) {
    const code = part.match(/<CharCode>([A-Z]{3})<\/CharCode>/)?.[1];
    const units = Number(part.match(/<Nominal>(\d+)<\/Nominal>/)?.[1]);
    const value = Number(
      part.match(/<Value>([\d,.]+)<\/Value>/)?.[1].replace(",", "."),
    );
    if (code && units > 0 && value > 0 && Number.isFinite(value / units))
      rates[code] = value / units;
  }
  if (!Object.keys(rates).length) throw Error("Нет котировок");
  return { date, rates };
}
async function exchange() {
  // The undated feed can already contain tomorrow's rates.
  const date = new Date()
    .toLocaleDateString("sv-SE")
    .split("-")
    .reverse()
    .join("/");
  const r = await fetch(endpoint + "?date_req=" + date, {
    signal: AbortSignal.timeout(9000),
    redirect: "error",
  });
  if (!r.ok) throw Error("ЦБ РФ");
  return parseRates(await r.text());
}
function inRub(o, fx) {
  const currency = o.currency || "RUB";
  if (currency === "RUB" || !o.amount || o.stale) return o;
  const rate = fx?.rates?.[currency];
  if (!(rate > 0 && Number.isFinite(rate))) return o;
  return {
    ...o,
    original: o.amount,
    originalCurrency: currency,
    amount: Math.round(o.amount * rate * 100) / 100,
    currency: "RUB",
    rateDate: fx.date,
    estimate: true,
  };
}
module.exports = { exchange, parseRates, inRub };
