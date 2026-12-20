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
const cities = {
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
function timetable(html, url, mode, leg, date, a, b, limit = 6) {
  const list = [];
  for (const x of segments(html)) {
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

const { combine, priceRows } = require("./fares.cjs");
async function find(input, signal) {
  const { from, to, depart, back } = input;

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
    const rows = timetable(h, url, mode, leg, date, x[0], y[0], 80);
    for (const r of rows) {
      r.from = x[0];
      r.to = y[0];
      if (mode === "plane") {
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
            ? [city("Краснодар"), city("Сочи")]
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
      for (const via of hubs)
        if (via[0] && ![x[0], y[0]].includes(via[0])) {
          const airFirst = input.airFirst ?? (start[0] !== 39 && end[0] === 39);
          const fly = leg === "out" ? airFirst : !airFirst;
          tasks.push(
            Promise.all([
              route(leg, date, x, via, fly ? "plane" : "train"),
              route(leg, date, via, y, fly ? "train" : "plane"),
            ]).then(([a, b]) =>
              combine(a, b, via[0]).map((r) => ({
                ...r,
                via: via[2][0].toUpperCase() + via[2].slice(1),
              })),
            ),
          );
        }
      for (const mode of ["train", "plane"])
        if (input[mode])
          tasks.push(
            route(leg, date, x, y, mode).then((rows) =>
              rows.slice(0, mode === "train" ? 64 : 6),
            ),
          );
    }
  }
  const slug = abroad[end[0]] || cities[end[2]]?.[1] || end[1];
  if (input.hotel && slug && depart < back) {
    const url =
      "https://101hotels.com/" +
      (slug.includes("/") ? "" : "main/cities/") +
      slug +
      "?in=" +
      ru(depart) +
      "&out=" +
      ru(back) +
      "&adults=1&children=";
    tasks.push(
      get(url).then((h) => hotels(h, depart, back, slug, input.location)),
    );
  }
  if (!tasks.length) {
    if (!end[0])
      throw Error(
        "Город назначения не найден. Проверьте название, регион и соединение.",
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
  return rows.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}
function offers(data, input, allowed) {
  const list = [];
  for (const o of Array.isArray(data?.options) ? data.options : []) {
    if (
      !o ||
      !o.title ||
      !["out", "back", "hotel"].includes(o.leg) ||
      o.date !== (o.leg === "back" ? input.back : input.depart)
    )
      continue;
    if (
      o.leg === "hotel"
        ? !input.hotel ||
          o.category !== "Отель" ||
          o.back !== input.back ||
          input.back <= input.depart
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
module.exports = { segments, timetable, hotels, find, offers };
