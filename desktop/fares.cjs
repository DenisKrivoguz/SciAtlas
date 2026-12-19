const { decodeHtml } = require("./profiles.cjs");
const codes = {
  10262: "evn",
  56: "cek",
  213: "mow",
  43: "kzn",
  2: "led",
  39: "rov",
  38: "vog",
  54: "svx",
  65: "ovb",
  35: "krr",
  239: "aer",
  51: "kuf",
  47: "goj",
  172: "ufa",
  193: "voz",
  50: "pee",
  67: "tof",
  63: "ikt",
  62: "kja",
  75: "vvo",
  66: "oms",
  194: "rtw",
  55: "tjm",
  22: "kgd",
};
const norm = (n) =>
  String(n || "")
    .replace(/[*\s]/g, "")
    .toUpperCase();
const valid = (n) => Number.isFinite(n) && n > 0;
const when = () => new Date().toLocaleDateString("sv-SE");
function trainData(html, from, to, date, today = when()) {
  // Only parse the JSON snapshot, never execute page scripts.
  let state;
  try {
    const raw = html.match(/var appInitialState\s*=\s*(\{[^\n]+\})\s*;/)?.[1];
    state = JSON.parse(raw).railwayPage.railwayAppWidgetResponse.state;
  } catch {
    return {};
  }
  const matches = (a, b) => a?.translit === from && b?.translit === to;

  const prices = new Map(),
    byClass = new Map(),
    samples = new Map();
  const names = { 0: "Купе", 1: "СВ", 2: "Люкс", 4: "Плацкарт", 5: "Сидячий" };
  for (const t of state.trainsPage?.trains || []) {
    if (!matches(t.passengerFromStation, t.passengerToStation)) continue;
    const day = t.localDepartureDate?.slice(0, 10);
    if (!day || day < today) continue;
    const offers = {};
    for (const c of t.cars || []) {
      if (
        c.isPreOrder ||
        !(c.places?.totalCount > 0) ||
        !valid(c.totalMinTariff)
      )
        continue;
      const name = names[c.type] || "Другой";
      offers[name] = Math.min(offers[name] ?? Infinity, c.totalMinTariff);
    }
    for (const [k, v] of Object.entries(offers)) {
      if (!samples.has(k)) samples.set(k, []);
      samples.get(k).push(v);
    }
    if (day !== date) continue;
    for (const n of [t.number, t.displayNumber].filter(Boolean)) {
      const key = norm(n) + "/" + t.localDepartureDate.slice(11, 16);
      const classes = byClass.get(key) || {};
      for (const [k, v] of Object.entries(offers))
        classes[k] = Math.min(classes[k] ?? Infinity, v);
      byClass.set(key, classes);
      if (Object.keys(classes).length)
        prices.set(key, Math.min(...Object.values(classes)));
    }
  }
  const classEstimates = {};
  for (const [k, amounts] of samples) {
    amounts.sort((a, b) => a - b);
    classEstimates[k] = Math.round(
      (amounts[(amounts.length - 1) >> 1] + amounts[amounts.length >> 1]) / 2,
    );
  }
  const values = { prices, byClass, classEstimates };
  const cal = state.bestPrices?.departureBestPrices;
  if (!matches(cal?.fromStation, cal?.toStation)) return values;
  const days = (cal.prices || [])
    .filter(
      (p) =>
        valid(p.price) &&
        Number.isFinite(p.fee) &&
        p.fee >= 0 &&
        p.departureDate?.slice(0, 10) >= today,
    )
    .sort((a, b) => a.departureDate.localeCompare(b.departureDate))
    .slice(0, 14);
  const minima = days.map((p) => p.price + p.fee).sort((a, b) => a - b);
  if (!minima.length) return values;
  return {
    ...values,
    estimate: Math.round(
      (minima[(minima.length - 1) >> 1] + minima[minima.length >> 1]) / 2,
    ),
    sample: days.length,
  };
}
function airAverage(html, from, to) {
  const txt = decodeHtml(html);
  if (!txt.toLowerCase().includes((from + " — " + to).toLowerCase())) return;
  const value = Number(
    txt
      .match(/(\d[\d ]{0,8})\s*₽\s*Средняя цена авиабилетов/i)?.[1]
      ?.replace(/\s/g, ""),
  );
  return valid(value) ? value : undefined;
}
async function priceRows(rows, mode, from, to, date, get, bag) {
  if (!rows.length) return rows;
  const [a, x, na] = from,
    [b, y, nb] = to;
  const today = when();
  if (mode === "plane") {
    if (!codes[a] || !codes[b] || bag) return rows;
    const source =
      "https://www.aviasales.ru/routes/" + codes[a] + "/" + codes[b];
    const amount = airAverage(await get(source).catch(() => ""), na, nb);
    if (amount)
      for (const r of rows)
        Object.assign(r, {
          amount,
          estimate: true,
          priceDate: today,
          priceUrl: source,
          quote: "Авиасейлс · средняя цена по направлению, без гарантии багажа",
        });
    return rows;
  }
  if (!x || !y) return rows;
  const base = "https://www.ufs-online.ru/kupit-zhd-bilety/" + x + "/" + y;
  const dated = base + "?date=" + date.split("-").reverse().join(".");
  const current = Date.parse(date) - Date.parse(today) < 90 * 86400000;
  const read = async (u) =>
    trainData(await get(u).catch(() => ""), x, y, date, today);
  const data = await read(current ? dated : base);
  const ref =
    current && !data.estimate && !data.prices?.size ? await read(base) : data;
  for (const r of rows) {
    const key = norm(r.number) + "/" + r.times.slice(0, 5);
    const exact = data.byClass?.get(key);
    const fares = exact ?? ref.classEstimates;
    if (fares && Object.keys(fares).length) {
      const amount = Math.min(...Object.values(fares));
      Object.assign(r, {
        fares,
        amount,
        minimum: true,
        estimate: !exact,
        priceDate: today,
        priceUrl: exact ? dated : base,
        booking: dated,
        quote: exact
          ? "UFS.Travel · места на этот поезд на дату выезда"
          : "UFS.Travel · ориентир по классу вагона, медиана минимальных цен на доступных поездах направления",
      });
    } else if (!exact && ref.estimate) {
      Object.assign(r, {
        amount: ref.estimate,
        estimate: true,
        priceDate: today,
        priceUrl: base,
        booking: dated,
        quote: "UFS.Travel · общий ориентир без разбивки по классам",
      });
    } else if (exact) r.soldOut = true;
  }
  return rows;
}
const duration = (m) =>
  Math.floor(m / 60) + " ч" + (m % 60 ? " " + (m % 60) + " мин" : "");
function combine(first, second, via) {
  const results = [];
  for (const a of first)
    for (const b of second) {
      const wait = (Date.parse(b.departure) - Date.parse(a.arrival)) / 60000;
      const mins = (Date.parse(b.arrival) - Date.parse(a.departure)) / 60000;
      if (
        !(wait >= 240 && wait <= 600 && mins > wait) ||
        a.leg !== b.leg ||
        a.category === b.category ||
        a.to !== via ||
        b.from !== via
      )
        continue;
      results.push({
        leg: a.leg,
        category: "Пересадка",
        date: a.date,
        via,
        parts: [a, b],
        duration: duration(mins),
        wait: duration(wait),
        departure: a.departure,
        arrival: b.arrival,
        times: a.times.slice(0, 5) + " → " + b.times.split(" → ")[1],
        title: a.number + " + " + b.number,
        detail: via + " · " + duration(wait) + " на переезд",
        amount: a.amount && b.amount ? a.amount + b.amount : undefined,
        estimate: !!(a.estimate || b.estimate),
        priceDate: a.priceDate,
        minimum: true,
        quote:
          "Два отдельных билета. Переезд между вокзалом и аэропортом оплачивается отдельно.",
      });
    }
  const used = new Set();
  return results
    .sort(
      (a, b) =>
        Date.parse(a.arrival) -
        Date.parse(a.departure) -
        (Date.parse(b.arrival) - Date.parse(b.departure)),
    )
    .filter((o) => {
      const stamp = o.departure;
      if (used.has(stamp)) return false;
      used.add(stamp);
      return true;
    })
    .slice(0, 36);
}
module.exports = { trainData, airAverage, priceRows, combine };
