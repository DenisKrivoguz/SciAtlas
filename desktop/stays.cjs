const { decodeHtml } = require("./profiles.cjs");
// Trip.com city pages expose nightly guide prices, not inventory for a stay.
const destinations = [
  ["чанша", "changsha", 206],
  ["гуанчжоу", "guangzhou", 32],
  ["пекин", "beijing", 1],
  ["шанхай", "shanghai", 2],
  ["шэньчжэнь", "shenzhen", 30],
  ["чэнду", "chengdu", 28],
  ["чунцин", "chongqing", 4],
  ["чжухай", "zhuhai", 31],
  ["ханчжоу", "hangzhou", 17],
  ["чжанцзяцзе", "zhangjiajie", 27],
  ["куньмин", "kunming", 34],
];
function tripCity(end) {
  const entry = destinations.find(
    ([name, slug]) => name === end[2] || slug === end[1],
  );
  if (!entry) return;
  const [, slug, id] = entry;
  return "https://ru.trip.com/hotels/" + slug + "-hotels-list-" + id + "/";
}
function stayEstimates(html, source, depart, back) {
  const nights = (Date.parse(back) - Date.parse(depart)) / 86400000;
  if (
    !Number.isInteger(nights) ||
    nights < 1 ||
    !source ||
    !html.includes('rel="canonical" href="' + source + '"')
  )
    return [];
  const prefix = source.split("-hotels-list-")[0] + "-hotel-detail-";
  const rows = new Map();
  for (const [, href, body] of html.matchAll(
    /<a href="([^"]+)" class="Template-Grid-Hotel-Cards-hotel-card">([\s\S]*?)<\/a>/g,
  )) {
    if (
      !href.startsWith(prefix) ||
      !/^\d+\/[a-z\d-]+\/$/.test(href.slice(prefix.length))
    )
      continue;
    const price = body.match(
      /class="Template-Grid-Hotel-Cards-hotel-price">\s*RUB\s+([\d\s]+)\s*<span>1 ночь<\/span>/,
    );
    const nightly = Number(price?.[1].replace(/\s/g, ""));
    const title = decodeHtml(body.match(/<h3>([^<]+)/)?.[1] || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!title || !Number.isSafeInteger(nightly) || nightly <= 0) continue;
    const detail = decodeHtml(
      body.match(/-hotel-location">\s*(?:📍\s*)?([^<]+)/)?.[1] || "",
    ).trim();
    const image = body.match(
      /<img src="(https:\/\/ak-d\.tripcdn\.com\/images\/[^"]+)"/,
    )?.[1];
    const url = new URL(href);
    url.search = new URLSearchParams({
      checkin: depart,
      checkout: back,
      adult: "1",
      curr: "RUB",
    }).toString();
    rows.set(href, {
      title,
      detail,
      image,
      leg: "hotel",
      date: depart,
      back,
      category: "Отель",
      duration: nights + " ноч.",
      nightly,
      amount: nightly * nights,
      currency: "RUB",
      estimate: true,
      provider: "Trip.com",
      url: url.href,
      priceSource: "Trip.com",
      priceUrl: source,
      priceDate: new Date().toLocaleDateString("sv-SE"),
      quote:
        "Ориентир за весь срок. Наличие номеров и цену на даты проверьте в отеле.",
    });
  }
  return [...rows.values()].sort((a, b) => a.amount - b.amount);
}
module.exports = { tripCity, stayEstimates };
const { stayPage } = require("./stayBrowser.cjs");
const regions = {
  чунцин: ["china/chongqing", "chongqing"],
  алматы: ["kazakhstan/almaty", "almaty"],
  астана: ["kazakhstan/astana", "astana"],
  ташкент: ["uzbekistan/tashkent", "tashkent"],
  минск: ["belarus/minsk", "minsk"],
  чанша: ["china/changsha", "changsha"],
  гуанчжоу: ["china/guangzhou", "guangzhou"],
  пекин: ["china/beijing", "beijing"],
  шанхай: ["china/shanghai", "shanghai"],
  чэнду: ["china/chengdu", "chengdu"],
  шэньчжэнь: ["china/shenzhen", "shenzhen"],
  москва: ["russia/moscow", "moscow", "oteli-v-moskve"],
  "санкт-петербург": [
    "russia/st._petersburg",
    "saint-petersburg",
    "oteli-v-sankt-peterburge",
  ],
  "ростов-на-дону": [
    "russia/rostov-on-don",
    "rostov-on-don",
    "oteli-v-rostove-na-donu",
  ],
  казань: ["russia/kazan", "kazan", "oteli-v-kazani"],
  сочи: ["russia/sochi", "sochi", "oteli-v-sochi"],
  краснодар: ["russia/krasnodar", "krasnodar", "oteli-v-krasnodare"],
  новосибирск: ["russia/novosibirsk", "novosibirsk", "oteli-v-novosibirske"],
  челябинск: ["russia/chelyabinsk", "chelyabinsk", "oteli-v-chelyabinske"],
  ереван: ["armenia/yerevan", "yerevan", "luchshie-oteli-erevana"],
};
const ruDate = (d) => d.split("-").reverse().join(".");
// Only build URLs from a resolved city slug and the country in its
// geographic record. parsePage also checks the actual hotel path and dates.
const countryPaths = {
  китай: "china",
  казахстан: "kazakhstan",
  вьетнам: "vietnam",
  индия: "india",
  узбекистан: "uzbekistan",
  армения: "armenia",
  таиланд: "thailand",
  беларусь: "belarus",
  индонезия: "indonesia",
  азербайджан: "azerbaijan",
  киргизия: "kyrgyzstan",
  турция: "turkey",
  грузия: "georgia",
  малайзия: "malaysia",
  монголия: "mongolia",
  япония: "japan",
  сербия: "serbia",
  туркменистан: "turkmenistan",
  таджикистан: "tajikistan",
};
function cityRoutes([id, slug, name, country]) {
  if (Object.hasOwn(regions, name)) return regions[name];
  if (!id || !slug || !/^[a-z0-9][a-z0-9_-]*$/.test(slug)) return;
  const path = Object.hasOwn(countryPaths, country)
    ? countryPaths[country]
    : "";
  const normalized =
    name === "ханчжоу"
      ? "hangzhou"
      : name === "сиань"
        ? "xian"
        : slug.replaceAll("_", "-");
  if (path) return [path + "/" + normalized, normalized];
  if (
    !country ||
    country === "россия" ||
    /область|край|республика|округ/.test(country)
  )
    return ["russia/" + normalized, normalized];
}
function sources(end, depart, back) {
  const r = cityRoutes(end);
  if (!r) return [];
  const [island, ya, oz] = r;
  return [
    "https://ostrovok.ru/hotel/" +
      island +
      "/?dates=" +
      ruDate(depart) +
      "-" +
      ruDate(back) +
      "&guests=1",
    "https://travel.yandex.ru/hotels/" +
      ya +
      "/?checkin=" +
      depart +
      "&checkout=" +
      back +
      "&adults=1",
    ...(oz ? ["https://www.ozon.ru/travel/hotels/category/" + oz + "/"] : []),
  ];
}
function parsePage(source, items, depart, back) {
  const site = new URL(source);
  const provider = {
    "ostrovok.ru": "Островок",
    "www.ozon.ru": "Ozon Travel",
    "travel.yandex.ru": "Яндекс Путешествия",
  }[site.host];
  const nights = (Date.parse(back) - Date.parse(depart)) / 86400000;
  if (
    !provider ||
    nights < 1 ||
    !Number.isInteger(nights) ||
    !Array.isArray(items)
  )
    return [];
  const estimate = provider !== "Островок";
  const rows = new Map();
  for (const item of items) {
    try {
      const { title, rate, terms, detail, image } = item;
      const dest = new URL(item.url);
      if (
        !title ||
        title.length > 240 ||
        dest.origin !== site.origin ||
        dest.username ||
        dest.password
      )
        continue;
      if (!/^(?:₽\s*\d{1,3}(?:[,\s]\d{3})*|[\d\s]+\s*₽)$/.test(rate)) continue;
      const price = Number(rate.replace(/[^\d]/g, ""));
      if (!Number.isSafeInteger(price) || price < 1) continue;
      if (!estimate) {
        const count = terms?.match(/(\d+)\s*(?:ноч|night)/i);
        if (
          (count
            ? Number(count[1])
            : /^(?:for (?:a )?night\b|за ночь(?:\s|$))/i.test(terms)
              ? 1
              : 0) !== nights ||
          !dest.pathname.startsWith(site.pathname + "mid") ||
          dest.searchParams.get("dates") !==
            ruDate(depart) + "-" + ruDate(back) ||
          dest.searchParams.get("guests") !== "1"
        )
          continue;
        dest.search = site.search;
      } else if (provider === "Ozon Travel") {
        if (!dest.pathname.startsWith("/travel/hotels/product/")) continue;
        dest.search = "";
      } else {
        if (
          !dest.pathname.startsWith(site.pathname) ||
          !/^[-a-z0-9]+\/$/.test(dest.pathname.slice(site.pathname.length))
        )
          continue;
        dest.search = site.search;
      }
      dest.hash = "";
      rows.set(dest.pathname, {
        title,
        detail: detail || "",
        url: dest.href,
        image:
          /^https:\/\/(?:cdn\.ostrovok\.ru|cdn\d+\.ozonusercontent\.com|avatars\.mds\.yandex\.net)\//.test(
            image,
          )
            ? image
            : undefined,
        date: depart,
        back,
        leg: "hotel",
        category: "Отель",
        duration: nights + " ноч.",
        currency: "RUB",
        amount: estimate ? price * nights : price,
        estimate,
        nightly: estimate ? price : undefined,
        provider,
        priceDate: new Date().toLocaleDateString("sv-SE"),
        quote:
          provider +
          (estimate
            ? " · ориентир по цене за ночь"
            : " · за весь срок для одного гостя"),
      });
    } catch {}
  }
  return [...rows.values()].sort((a, b) => a.amount - b.amount);
}
async function liveStays(end, depart, back, signal) {
  const results = await Promise.allSettled(
    sources(end, depart, back).map(async (url) =>
      parsePage(url, await stayPage(url, signal), depart, back),
    ),
  );
  return results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}
Object.assign(module.exports, { liveStays, sources, parsePage });
