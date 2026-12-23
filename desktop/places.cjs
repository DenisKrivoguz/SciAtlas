// The schedule service identifies settlements by c..., stations by s...
// Do not book a similarly named station or silently pick the first namesake.
const norm = (s) =>
  String(s || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[-_–\s]+/g, " ")
    .trim();
const aliases = {
  重庆: "чунцин",
  重庆市: "чунцин",
  "chong qing": "чунцин",
  "чонг куинг": "чунцин",
  чонгкинг: "чунцин",
  чонгкин: "чунцин",
  чонгцин: "чунцин",
  "чун цин": "чунцин",
  chungking: "чунцин",
  成都市: "чэнду",
  成都: "чэнду",
  深圳: "шэньчжэнь",
  深圳市: "шэньчжэнь",
  昆明: "куньмин",
  杭州: "ханчжоу",
  武汉: "ухань",
  哈尔滨: "харбин",
  南京: "нанкин",
  西安: "сиань",
  "xi'an": "сиань",
  xian: "сиань",
  hangzhou: "ханчжоу",
  北京市: "пекин",
  上海市: "шанхай",
  广州: "гуанчжоу",
  广州市: "гуанчжоу",
  长沙: "чанша",
  长沙市: "чанша",
  北京: "пекин",
  上海: "шанхай",
  yerevan: "ереван",
  erevan: "ереван",
  երևան: "ереван",
  երեւան: "ереван",
  chelyabinsk: "челябинск",
  moscow: "москва",
  "rostov on don": "ростов-на-дону",
};
const abroad = {
  10262: "armenia/erevan",
  22177: "kazakhstan/almaty",
  163: "kazakhstan/astana",
  157: "belarus/minsk",
  10335: "uzbekistan/tashkent",
};
function settlement(raw, query) {
  const candidates = raw?.[1];
  if (!Array.isArray(candidates)) return [];
  const [name, area] = query.split(/[,·]/).map(norm);
  const rows = candidates.filter(
    (r) =>
      Array.isArray(r) &&
      /^c\d+$/.test(r[0]) &&
      [r[1], r[3]].some((s) => s && norm(s) === name),
  );
  const precise =
    rows.length > 1 && area
      ? rows.filter((r) => norm(r[2]).includes(area))
      : rows;
  if (precise.length > 1)
    throw Error("Уточните регион города «" + query + "» через запятую");
  if (!precise.length) return [];
  const [id, title, region, slug] = precise[0];
  return [
    Number(id.slice(1)),
    /^[a-z0-9_-]+$/.test(slug) ? slug : "",
    title.toLowerCase(),
    norm(
      String(region || "")
        .split(",")
        .pop(),
    ),
  ];
}
async function resolveCity(query, lookup, get) {
  const parts = String(query || "")
    .split(/[,·]/)
    .map((s) => s.trim().replace(/^г\.\s*/i, ""));
  const first = Object.hasOwn(aliases, norm(parts[0]))
    ? aliases[norm(parts[0])]
    : parts[0];
  const known = lookup(first);
  if (
    known[0] ||
    !first ||
    /^(?:неизвестно|онлайн|online|дистанционно|не указан[оа]?)$/i.test(first)
  )
    return known;
  const data = await get(
    "https://suggests.rasp.yandex-net.ru/all_suggests?format=old&part=" +
      encodeURIComponent(first),
  )
    .then(JSON.parse)
    .catch(() => {
      throw Error("Справочник городов недоступен. Повторите поиск позже.");
    });
  if (!Array.isArray(data?.[1]))
    throw Error(
      "Справочник городов вернул неполные данные. Повторите поиск позже.",
    );
  return settlement(data, [first, ...parts.slice(1)].join(","));
}
function point(value) {
  const m = String(value || "").match(
    /^\s*(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)\s*$/,
  );
  if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180)
    return [+m[1], +m[2]];
}
function distance(origin, hotel) {
  const a = point(origin),
    b = point(hotel);
  if (!a || !b) return;
  const r = Math.PI / 180;
  const z =
    Math.sin(((a[0] - b[0]) * r) / 2) ** 2 +
    Math.cos(a[0] * r) *
      Math.cos(b[0] * r) *
      Math.sin(((a[1] - b[1]) * r) / 2) ** 2;
  return Math.round(12742000 * Math.asin(Math.min(1, Math.sqrt(z))));
}
module.exports = { resolveCity, settlement, point, distance, abroad };
