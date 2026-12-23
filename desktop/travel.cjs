function segments(html) {
  const p = html.indexOf('"segments":[');
  if (p < 0) return [];
  const start = html.indexOf("[", p);
  let level = 0,
    quote = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === '"') quote = false;
      continue;
    }
    if (c === '"') quote = true;
    else if (c === "[") level++;
    else if (c === "]" && !--level) {
      try {
        return JSON.parse(html.slice(start, i + 1));
      } catch {
        return [];
      }
    }
  }
  return [];
}
const { decodeHtml } = require("./profiles.cjs");
const { resolveCity, distance, abroad } = require("./places.cjs");
const { connection, flightPrice } = require("./connections.cjs");
const { tripCity, stayEstimates, liveStays } = require("./stays.cjs");
const cities = {
  чунцин: [22319, "chongqing"],
  гуанчжоу: [21431, "guangzhou"],
  чанша: [20895, "changsha"],
  пекин: [10590, "beijing"],
  шанхай: [10599, "shanghai"],
  ереван: [10262, "yerevan"],
  челябинск: [56, "chelyabinsk"],
  барнаул: [197, "barnaul"],
  москва: [213, "moskva"],
  казань: [43, "kazan"],
  "санкт-петербург": [2, "sankt-peterburg"],
  "ростов-на-дону": [39, "rostov-na-donu"],
  волгоград: [38, "volgograd"],
  екатеринбург: [54, "ekaterinburg"],
  новосибирск: [65, "novosibirsk"],
  краснодар: [35, "krasnodar"],
  сочи: [239, "sochi"],
  самара: [51, "samara"],
  "нижний новгород": [47, "nizhniy_novgorod"],
  уфа: [172, "ufa"],
  воронеж: [193, "voronezh"],
  пермь: [50, "perm"],
  томск: [67, "tomsk"],
  иркутск: [63, "irkutsk"],
  красноярск: [62, "krasnoyarsk"],
  владивосток: [75, "vladivostok"],
  омск: [66, "omsk"],
  саратов: [194, "saratov"],
  тюмень: [55, "tyumen"],
  калининград: [22, "kaliningrad"],
  пятигорск: [11074, "pyatigorsk"],
};
function city(str = "") {
  const name = str
    .toLowerCase()
    .split(/[,·]/)
    .map((s) => s.trim().replace(/^г\.\s*/, ""))
    .map(
      (s) =>
        ({ moscow: "москва", "saint petersburg": "санкт-петербург" })[s] ||
        Object.keys(cities).find(
          (k) => cities[k][1].replaceAll("_", "-") === s,
        ) ||
        s,
    )
    .find((s) => Object.hasOwn(cities, s));
  return name
    ? [cities[name][0], cities[name][1].replaceAll("_", "-"), name]
    : [];
}
const ru = (d) => d.split("-").reverse().join(".");
function timetable(
  html,
  url,
  mode,
  leg,
  date,
  a,
  b,
  limit = 6,
  transfers = false,
  bag = false,
) {
  const list = [];
  for (const x of segments(html)) {
    if (x.isTransfer) {
      if (mode === "plane" && transfers) {
        const flight = connection(x, url, leg, date, a, b, bag);
        if (flight) list.push(flight);
      }
      continue;
    }
    if (
      x.transport?.code !== mode ||
      x.stationFrom?.settlementId !== a ||
      x.stationTo?.settlementId !== b ||
      x.isGone ||
      x.cancelType ||
      !x.number ||
      x.departureLocalDt?.slice(0, 10) !== date ||
      !x.arrivalLocalDt ||
      !x.duration
    )
      continue;
    const times =
      x.departureLocalDt.slice(11, 16) +
      " → " +
      x.arrivalLocalDt.slice(11, 16) +
      (x.arrivalLocalDt.startsWith(date)
        ? ""
        : " · " + ru(x.arrivalLocalDt.slice(0, 10)));
    const category = mode === "train" ? "Поезд" : "Самолёт",
      mins = Math.round(x.duration / 60);
    const link = new URL(url);
    list.push({
      leg,
      category,
      number: x.number,
      startStation: x.stationFrom.id,
      endStation: x.stationTo.id,
      fromCity: x.stationFrom.settlement?.title,
      toCity: x.stationTo.settlement?.title,
      carrier: x.company?.title,
      ...(mode === "plane" ? flightPrice(x, bag) : {}),
      departure: x.departureLocalDt,
      arrival: x.arrivalLocalDt,
      date,
      times,
      title: [x.number, x.company?.title].filter(Boolean).join(" · "),
      duration:
        Math.floor(mins / 60) + " ч " + (mins % 60 ? (mins % 60) + " мин" : ""),
      detail: x.stationFrom.title + " → " + x.stationTo.title,
      url: link.href,
      provider: "Яндекс Расписания",
    });
  }
  return list.slice(0, limit);
}
function hotels(html, depart, back, slug, origin) {
  const path = slug.includes("/") ? "/" + slug : "/main/cities/" + slug;
  const canonical = html
    .match(/property="og:url"\s+content="([^"]+)"/)?.[1]
    ?.replaceAll("&amp;", "&");
  if (
    !canonical ||
    !canonical.includes("in=" + ru(depart) + "&out=" + ru(back)) ||
    !canonical.startsWith("https://101hotels.com" + path + "?")
  )
    return [];
  const list = [];
  for (const part of html
    .split('itemtype="https://schema.org/Hotel"')
    .slice(1)) {
    const title = decodeHtml(part.match(/<span itemprop="name">([^<]+)/)?.[1]);
    const detail = decodeHtml(
      part.match(/<span itemprop="streetAddress"[^>]*>([^<]+)/)?.[1],
    );
    const image = part.match(
      /<img[^>]*src="(https:\/\/[^"]+)"[^>]*itemprop="image"/,
    )?.[1];
    const link = part.match(
      /<a href="(\/[^"]+\.html)" class="price-value-link[^"]*"(?:\s*data-query_params="(\?[^"]+)")?/,
    );
    const price = part.match(
      /data-price-currency="([A-Z]{3})" data-price-value="([\d.]+)"/,
    );
    const amount = Number(price?.[2]),
      currency = price?.[1];
    if (
      !title ||
      !link ||
      !link[1].startsWith(path + "/") ||
      !Number.isFinite(amount) ||
      amount <= 0
    )
      continue;
    const u = new URL(
      link[1] + (link[2] || "").replaceAll("&amp;", "&"),
      "https://101hotels.com",
    );
    for (const [k, v] of Object.entries({
      in: ru(depart),
      out: ru(back),
      adults: "1",
      children: "",
    }))
      u.searchParams.set(k, v);
    u.hash = "hotel-rooms-container";
    const coords = ["latitude", "longitude"].map(
      (k) =>
        part.match(
          new RegExp('itemprop="' + k + '"\\s+content="([\\d.\\-]+)"'),
        )?.[1],
    );
    const meters = distance(origin, coords);
    list.push({
      title,
      meters,
      currency,
      detail:
        meters == null
          ? detail
          : (meters < 1000
              ? meters + " м"
              : (meters / 1000).toFixed(1) + " км") +
            " по прямой до площадки · " +
            detail,
      leg: "hotel",
      date: depart,
      back,
      category: "Отель",
      duration: (Date.parse(back) - Date.parse(depart)) / 86400000 + " ноч.",
      image,
      amount,
      priceDate: new Date().toLocaleDateString("sv-SE"),
      url: u.href,
      provider: "101Hotels",
      minimum: true,
    });
  }
  if (list.some((x) => x.meters != null))
    return list
      .sort(
        (a, b) =>
          (a.meters ?? Infinity) - (b.meters ?? Infinity) ||
          a.amount - b.amount,
      )
      .slice(0, 8);
  list.sort((a, b) => a.amount - b.amount);
  return [
    ...new Set([
      0,
      1,
      2,
      Math.floor(list.length / 3),
      Math.floor(list.length / 2),
      Math.floor(list.length * 0.8),
    ]),
  ]
    .map((i) => list[i])
    .filter(Boolean);
}

const { combine, priceRows, estimateFlights } = require("./fares.cjs");
// Retain the requested dates for the original search, return trip and hotel.
// Only the outbound timetable needs to be retried for an earlier arrival.
async function find(input, signal, progress = () => {}) {
  const today = new Date().toLocaleDateString("sv-SE");
  const rows = await planArrival(
    input,
    today,
    signal,
    async (depart, outboundOnly, modes = {}) => {
      const args = outboundOnly
        ? { ...input, ...modes, depart, hotel: false }
        : input;
      if (outboundOnly)
        progress("Проверяю выезд " + ru(depart) + " к началу мероприятия");
      return findDay(args, signal, outboundOnly);
    },
  );
  if (input.plane && rows.length) {
    await estimateFlights(rows, signal, progress);
  }
  return rows;
}
async function planArrival(input, today, signal, lookup) {
  const rows = await lookup(input.depart, false);
  const target = input.arriveBefore;
  if (
    !target ||
    !/^\d{4}-\d\d-\d\d$/.test(target) ||
    !Number.isFinite(Date.parse(target)) ||
    (!input.plane && !input.train) ||
    target <= today ||
    input.depart <= today ||
    input.depart > target ||
    input.depart > input.back
  )
    return rows;
  const dates = rows
    .filter((o) => o.leg === "out" && o.arrival)
    .map((o) => o.arrival.slice(0, 10))
    .sort();
  const timelyMode = (mode, list) =>
    list.some(
      (o) =>
        o.leg === "out" &&
        o.category === mode &&
        o.arrival?.slice(0, 10) < target,
    );
  const wantsTrain =
    rows.some((o) => o.leg === "out" && o.category === "Поезд") &&
    !timelyMode("Поезд", rows);
  if (dates[0] < target && !wantsTrain) return rows;
  const prior = (d, n) =>
    new Date(Date.parse(d) - n * 86400000).toISOString().slice(0, 10);
  // A 2-day journey needs a 3-day lead if the start time is unknown.
  const lead = dates.length
    ? Math.max(
        1,
        1 + Math.round((Date.parse(dates[0]) - Date.parse(target)) / 86400000),
      )
    : 1;
  const additional = [];
  let railOnly = dates[0] < target;
  for (const n of [lead, lead + 1]) {
    const depart = prior(input.depart, n);
    if (depart < today) break;
    signal.throwIfAborted();
    try {
      const earlier = railOnly
        ? await lookup(depart, true, { plane: false, via: "", mixed: false })
        : await lookup(depart, true);
      signal.throwIfAborted();
      const timely = earlier.filter(
        (o) =>
          o.leg === "out" &&
          o.arrival &&
          o.arrival.slice(0, 10) < target &&
          o.date === depart,
      );
      additional.push(...timely);
      if (timely.length) {
        if (!wantsTrain || timelyMode("Поезд", additional)) break;
        railOnly = true;
      }
    } catch {
      signal.throwIfAborted();
    }
  }
  return [...additional, ...rows];
}
async function findDay(input, signal, outboundOnly) {
  const { from, to, depart, back } = input;
  const today = new Date().toLocaleDateString("sv-SE");
  if (back < today)
    throw Error("Дата выезда прошла. Выберите новые даты поездки.");

  const check = AbortSignal.any([signal, AbortSignal.timeout(24000)]);
  const cache = new Map();
  function get(url) {
    if (!cache.has(url))
      cache.set(
        url,
        fetch(url, {
          signal: AbortSignal.any([check, AbortSignal.timeout(11500)]),
          redirect: "error",
        }).then((r) => {
          if (!r.ok) throw Error();
          return r.text();
        }),
      );
    return cache.get(url);
  }
  async function route(leg, date, x, y, mode) {
    const url =
      "https://rasp.yandex.ru/search/" +
      mode +
      "/?fromId=c" +
      x[0] +
      "&toId=c" +
      y[0] +
      "&when=" +
      date;
    const h = await get(url);
    const rows = timetable(
      h,
      url,
      mode,
      leg,
      date,
      x[0],
      y[0],
      80,
      !input.direct,
      input.bag,
    );
    for (const r of rows) {
      r.from = x[0];
      r.to = y[0];
      if (mode === "plane" && !r.parts) {
        const flight = r.number.replace(/\s+/g, "-");
        const link = "https://travel.yandex.ru/avia/flights/" + flight + "/";
        if (/^[A-Z0-9]{2,3}-\d+[A-Z]?$/.test(flight) && h.includes(link))
          r.booking = link + "?when=" + date;
        if (input.bag) r.quote = "Багаж нужно уточнить у перевозчика";
      }
    }
    return (await priceRows(rows, mode, x, y, date, get, input.bag)).filter(
      (row) => !row.soldOut,
    );
  }
  const [start, end] = await Promise.all([
    input.train || input.plane ? resolveCity(from, city, get) : [],
    resolveCity(to, city, get),
  ]);
  signal.throwIfAborted();
  const tasks = [];
  if (start[0] && end[0] && start[0] !== end[0]) {
    const hubs =
      input.mixed === false || input.direct || !input.train || !input.plane
        ? []
        : input.via
          ? [await resolveCity(input.via, city, get)]
          : [start[0], end[0]].includes(39)
            ? [city("Краснодар"), city("Сочи"), city("Москва")]
            : [];
    if (input.via && hubs.length && !hubs[0][0])
      throw Error(
        "Не удалось найти город пересадки. Уточните название или регион.",
      );
    if (input.via && hubs.length && [start[0], end[0]].includes(hubs[0][0]))
      throw Error("Выберите другой город пересадки.");
    for (const [leg, date, x, y] of [
      ["out", depart, start, end],
      ["back", back, end, start],
    ]) {
      if (date < today || (outboundOnly && leg !== "out")) continue;
      for (const via of hubs)
        if (via[0] && ![x[0], y[0]].includes(via[0])) {
          const airFirst = input.airFirst ?? (start[0] !== 39 && end[0] === 39);
          const fly = leg === "out" ? airFirst : !airFirst;
          tasks.push(
            (async () => {
              const first = await route(
                leg,
                date,
                x,
                via,
                fly ? "plane" : "train",
              );
              if (!first.length) return [];
              // Both Moscow and the southern rail hubs can require an overnight connection.
              const days = new Set();
              for (const r of first) {
                for (const hours of [4, 10]) {
                  const arrival = r.arrival;
                  const wall = Date.parse(arrival.slice(0, 19) + "Z");
                  if (Number.isFinite(wall))
                    days.add(
                      new Date(wall + hours * 3600000)
                        .toISOString()
                        .slice(0, 10),
                    );
                }
              }
              const second = await Promise.allSettled(
                [...days].map((d) =>
                  route(leg, d, via, y, fly ? "train" : "plane"),
                ),
              );
              const next = second.flatMap((r) =>
                r.status === "fulfilled" ? r.value : [],
              );
              return combine(
                first,
                next,
                via[0],
                via[2][0].toUpperCase() + via[2].slice(1),
              );
            })(),
          );
        }
      for (const mode of ["train", "plane"])
        if (input[mode])
          tasks.push(
            route(leg, date, x, y, mode).then((rows) =>
              rows.slice(0, mode === "train" ? 64 : 24),
            ),
          );
    }
  }
  const slug = abroad[end[0]] || cities[end[2]]?.[1] || end[1];
  const stayPage = tripCity(end);
  const checkIn = input.checkIn || depart;
  const night = input.hotel && end[0] && checkIn >= today && checkIn < back;
  if (night) {
    tasks.push(liveStays(end, checkIn, back, check));
  }
  if (night && stayPage) {
    tasks.push(
      get(stayPage).then((h) => stayEstimates(h, stayPage, checkIn, back)),
    );
  } else if (night && slug) {
    const url =
      "https://101hotels.com/" +
      (slug.includes("/") ? "" : "main/cities/") +
      slug +
      "?in=" +
      ru(checkIn) +
      "&out=" +
      ru(back) +
      "&adults=1&children=";
    tasks.push(
      get(url).then((h) => hotels(h, checkIn, back, slug, input.location)),
    );
  }
  if (!tasks.length) {
    if (!end[0])
      throw Error(
        "Город назначения не найден. Укажите в поле «Куда» только город и регион.",
      );
    if ((input.train || input.plane) && !start[0])
      throw Error(
        "Не удалось найти город отправления. Проверьте название и соединение.",
      );
    if (start[0] === end[0]) throw Error("Для поездки выберите разные города.");
    throw Error(
      "Выберите транспорт или укажите даты с ночёвкой для поиска отеля.",
    );
  }
  const rows = await Promise.allSettled(tasks);
  signal.throwIfAborted();
  if (tasks.length && rows.every((r) => r.status === "rejected"))
    throw Error(
      "Не удалось загрузить расписание и цены. Проверьте соединение и повторите поиск.",
    );
  const all = rows.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const hasStay = all.some((o) => o.leg === "hotel" && !o.estimate);
  return all
    .filter((o) => !hasStay || o.provider !== "Trip.com" || o.leg !== "hotel")
    .filter(
      (r) => r.leg !== "out" || !r.arrival || r.arrival.slice(0, 10) <= back,
    )
    .map((r) => (r.parts ? { ...r, category: "Пересадка" } : r))
    .sort((a, b) => {
      if (!a.parts || !b.parts) return Number(!!a.parts) - Number(!!b.parts);
      const duration = (r) => Date.parse(r.arrival) - Date.parse(r.departure);
      return a.parts.length - b.parts.length || duration(a) - duration(b);
    });
}
function offers(data, input, allowed) {
  const list = [];
  for (const o of Array.isArray(data?.options) ? data.options : []) {
    if (
      !o ||
      !o.title ||
      !["out", "back", "hotel"].includes(o.leg) ||
      o.date !==
        (o.leg === "back"
          ? input.back
          : o.leg === "hotel"
            ? input.checkIn || input.depart
            : input.depart)
    )
      continue;
    if (
      o.leg === "hotel"
        ? !input.hotel ||
          o.category !== "Отель" ||
          o.back !== input.back ||
          input.back <= (input.checkIn || input.depart)
        : !(
            (input.train && o.category === "Поезд") ||
            (input.plane && o.category === "Самолёт")
          ) ||
          !o.times ||
          (input.direct && o.direct !== true) ||
          (input.bag && o.category === "Самолёт" && o.bag !== true)
    )
      continue;
    let u;
    try {
      u = new URL(o.url);
    } catch {
      continue;
    }
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      (u.pathname === "/" && !u.search) ||
      /(\.|^)(google|metro|mosmetro)\./i.test(u.hostname) ||
      (allowed && !allowed.has(u.href))
    )
      continue;
    const row = {
      provider: u.hostname,
      url: u.href,
      assistant: true,
      priceDate: new Date().toLocaleDateString("sv-SE"),
    };
    for (const k of [
      "leg",
      "title",
      "detail",
      "times",
      "duration",
      "category",
      "date",
      "back",
    ])
      row[k] = String(o[k] || "").slice(0, 140);
    if (
      Number.isFinite(o.rub) &&
      o.rub > 0 &&
      o.quote &&
      [
        ...String(o.quote).matchAll(
          /(\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:[,.](\d{1,2}))?\s*(?:₽|руб|RUB)/gi,
        ),
      ].some(
        (m) => Number(m[1].replace(/\s/g, "") + "." + (m[2] || "0")) === o.rub,
      )
    ) {
      row.amount = o.rub;
      row.quote = String(o.quote).slice(0, 160);
    }
    if (!row.amount) continue;
    if (
      o.category === "Поезд" &&
      ["Плацкарт", "Купе", "СВ", "Сидячий", "Люкс"].includes(o.coach) &&
      new RegExp("(^|[^а-яё])" + o.coach + "([^а-яё]|$)", "i").test(
        row.quote,
      ) &&
      (row.quote.match(/(?:₽|руб|RUB)/gi) || []).length === 1 &&
      (
        row.quote.match(
          /плацкарт|купе|(?<![а-яё])св(?![а-яё])|сидячий|люкс/gi,
        ) || []
      ).length === 1
    )
      row.fares = { [o.coach]: row.amount };
    row.minimum = true;
    list.push(row);
  }
  return list.slice(0, 18);
}
module.exports = { segments, timetable, hotels, find, offers, planArrival };
