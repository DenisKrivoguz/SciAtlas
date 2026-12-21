const { decodeHtml } = require("./profiles.cjs");
const { interval } = require("./connections.cjs");
const codes = {
  20897: "ctu",
  11508: "ist",
  10594: "urc",
  22177: "ala",
  163: "nqz",
  10591: "sia",
  10562: "del",
  10552: "han",
  21431: "can",
  20895: "csx",
  10590: "bjs",
  10599: "sha",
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
// A city with multiple airports can have a different code from each airport.
// Only use an airport-specific source when BOTH station ids are known.
const airports = {
  9878677: "tfu",
  9632067: "ctu",
  9632063: "csx",
  9600416: "pek",
  9872384: "pkx",
  9600213: "svo",
  9623123: "krr",
  9628644: "can",
  9600374: "ovb",
  9600421: "ist",
  9600392: "ala",
  9623665: "urc",
  9623556: "nqz",
  9631698: "xiy",
  9623598: "del",
  9625047: "han",
};
function airportAverage(html, from, to) {
  const text = decodeHtml(html);
  const pair = [...text.slice(0, 350).matchAll(/\(([A-Z]{3})\)/g)];
  if (pair[0]?.[1] !== from.toUpperCase() || pair[1]?.[1] !== to.toUpperCase())
    return;
  const price = text.match(
    /следующих 30 дней[^.?!₽]{0,80}средняя цена билета в одну сторону из [^.?!₽]{1,170} составляет ([\d ]{1,10})\s*₽/i,
  );
  const amount = Number(price?.[1].replace(/\s/g, ""));
  if (valid(amount)) return amount;
}
async function estimateFlights(
  rows,
  signal,
  progress = () => {},
  read = async (url, sig) => {
    const response = await fetch(url, { signal: sig, redirect: "error" });
    if (!response.ok) return "";
    return response.text();
  },
) {
  const flights = rows
    .flatMap((o) => o.parts || [o])
    .filter((p) => p.category === "Самолёт" && !valid(p.amount));
  if (!flights.length) return;
  progress("Проверяю стоимость отдельных перелётов");
  const until = AbortSignal.any([signal, AbortSignal.timeout(14000)]);
  const today = when();
  // Cache only parsed numbers. A long itinerary can share flights with dozens of others.
  const sources = new Map();
  function quote(url, parse) {
    if (!sources.has(url))
      sources.set(
        url,
        (async () => {
          try {
            const html = await read(
              url,
              AbortSignal.any([until, AbortSignal.timeout(6500)]),
            );
            return html && parse(html);
          } catch {
            return undefined;
          }
        })(),
      );
    return sources.get(url);
  }
  const groups = new Map();
  for (const p of flights) {
    const key = [p.from, p.to, p.startStation, p.endStation].join("/");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  const queue = groups.values();
  async function worker() {
    for (const group of queue) {
      if (until.aborted) return;
      const p = group[0];
      const a = codes[p.from],
        b = codes[p.to],
        f = airports[p.startStation],
        t = airports[p.endStation];
      let amount, priceUrl, priceSource, description;
      if (a && b && p.fromCity && p.toCity) {
        priceUrl = "https://www.aviasales.ru/routes/" + a + "/" + b;
        amount = await quote(priceUrl, (h) =>
          airAverage(h, p.fromCity, p.toCity),
        );
        priceSource = "Авиасейлс";
        description = "средняя цена по направлению";
      }
      if (!valid(amount) && f && t && !until.aborted) {
        priceUrl = "https://ru.trip.com/flights/airport-" + f + "-" + t + "/";
        amount = await quote(priceUrl, (h) => airportAverage(h, f, t));
        priceSource = "Trip.com";
        description =
          "средняя цена в одну сторону на ближайшие 30 дней, включая варианты с одной пересадкой";
      }
      if (valid(amount))
        for (const flight of group)
          Object.assign(flight, {
            amount,
            estimate: true,
            priceDate: today,
            priceUrl,
            priceSource,
            quote:
              priceSource + " · " + description + " · багаж не подтверждён",
          });
    }
  }
  await Promise.all(Array.from({ length: Math.min(groups.size, 4) }, worker));
  signal.throwIfAborted();
  for (const row of rows) {
    if (!row.parts?.some((p) => p.category === "Самолёт" && p.estimate))
      continue;
    row.estimate = true;
    row.priceDate = today;
    row.amount = row.parts.every((p) => valid(p.amount))
      ? row.parts.reduce((n, p) => n + p.amount, 0)
      : undefined;
    row.quote =
      "Сумма по участкам с ориентировочными ценами" +
      (row.parts.some((p) => p.category === "Поезд")
        ? " · без переезда до аэропорта"
        : "");
  }
}

async function priceRows(rows, mode, from, to, date, get, bag) {
  if (!rows.length) return rows;
  const [a, x, na] = from,
    [b, y, nb] = to;
  const today = when();
  // Reprice flights once, after building complete itineraries and earlier departures.
  if (mode === "plane") {
    for (const row of rows)
      if (!row.parts) {
        row.fromCity ||= na;
        row.toCity ||= nb;
      }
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
function combine(first, second, via, city) {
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
      const parts = [...(a.parts || [a]), ...(b.parts || [b])];
      const stops = [parts[0].from, ...parts.map((p) => p.to)].filter(Boolean);
      if (new Set(stops).size !== stops.length) continue;
      const waits = [
        ...(a.waits || []),
        { city: city || String(via), wait: duration(wait), change: true },
        ...(b.waits || []),
      ];
      results.push({
        leg: a.leg,
        category: "Пересадка",
        date: a.date,
        via: city ? waits.map((w) => w.city).join(" → ") : via,
        waits,
        parts,
        duration: duration(mins),
        wait: duration(wait),
        departure: a.departure,
        arrival: b.arrival,
        times: interval(a.departure, b.arrival),
        title: parts.map((p) => p.number).join(" + "),
        detail: via + " · " + duration(wait) + " на переезд",
        amount: a.amount && b.amount ? a.amount + b.amount : undefined,
        estimate: !!(a.estimate || b.estimate),
        priceDate: a.priceDate,
        minimum: true,
        quote: "Переезд между вокзалом и аэропортом оплачивается отдельно.",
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
      const stamp = o.departure + "|" + o.via + "|" + o.title;
      if (used.has(stamp)) return false;
      used.add(stamp);
      return true;
    })
    .slice(0, 36);
}
module.exports = {
  trainData,
  airAverage,
  airportAverage,
  estimateFlights,
  priceRows,
  combine,
};
