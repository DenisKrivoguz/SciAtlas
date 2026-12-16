const vocabulary = new Map([
  [
    "ГИС",
    /\bGIS\b|(?:^|[^а-я])гис(?:$|[^а-я])|геоинформ|geoinform|геопространств|geospatial/iu,
  ],
  [
    "ДЗЗ",
    /(?:^|[^а-я])дзз(?:$|[^а-я])|remote sensing|дистанционн\S* зондирован|landsat|sentinel[- ]?\d|спутников\S* (?:данн|с[ъь][её]м)|\bASTER\b/iu,
  ],
  [
    "Искусственный интеллект",
    /искусственн\S* интеллект|машинн\S* обучен|нейросет|\bai\b|(?:^|[^а-я])ии(?:$|[^а-я])|artificial intelligence|machine learning|deep learning|geoai|random forest|neural network/iu,
  ],
  [
    "Гидрология",
    /гидролог|hydrolog|водо[её]м|оз[её]р|водохранилищ|\blakes?\b/iu,
  ],
  ["Ландшафтоведение", /ландшафт|landscape|геоэкосистем|geoecosystem/iu],
  [
    "Земной покров",
    /land cover|\bLULC\b|земн\S* покров|растительн\S* покров/iu,
  ],
  ["Почвоведение", /почв|\bsoils?\b|pedolog/iu],
  [
    "Урбанистика",
    /урбан|\burban|городск\S* (?:сред|пространств|застрой|агломер|планирован|климат)|свечение город/iu,
  ],
  ["Климатология", /климат|climat/iu],
  ["Агрономия", /агроном|агростресс|урожайност|agronom|crop yield/iu],
  ["Цифровые двойники", /цифров\S* двойн|digital twins?/iu],

  ["Экология", /эколог|ecolog|biodiversity|биоразнообраз/iu],
  ["Геология", /геолог|geolog|литолог|litholog/iu],
  ["География", /географ|geograph/iu],
  ["Биология", /биолог|biolog|генетик|genetic/iu],
  ["Медицина", /медицин|medicin|clinical|клиническ/iu],
  ["Химия", /хими[яч]|chemistry/iu],
  ["Экономика", /экономи|economics?/iu],
  ["Физика", /физик|physics/iu],
  ["Математика", /математик|mathematics/iu],
  ["Педагогика", /педагог|education/iu],
]);

function cleanTag(value) {
  return typeof value === "string"
    ? value
        .normalize("NFKC")
        .trim()
        .replace(/^#+/u, "")
        .trim()
        .replace(/\s+/gu, " ")
        .slice(0, 80)
    : "";
}
const key = (value) => cleanTag(value).toLocaleLowerCase("ru");

const patterns = new Map(
  [...vocabulary].map(([label, re]) => [key(label), re]),
);
function matchEventTopics(item, topics) {
  const text = [
    item.title,
    item.originalTitle,
    item.titleRu,
    item.titleEn,
    item.theme,
    item.evidence,
  ]
    .filter((x) => typeof x === "string")
    .join(" ")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/gu, " ");
  const assigned = new Set(
    Array.isArray(item.matchedTopics) ? item.matchedTopics.map(key) : [],
  );
  const words = new Set(text.split(/[^\p{L}\p{N}]+/u));
  return topics.filter((tag) => {
    const k = key(tag);
    if (!k) return false;
    return (
      assigned.has(k) ||
      patterns.get(k)?.test(text) ||
      (k.length < 4 ? words.has(k) : text.includes(k))
    );
  });
}
function relevant(row, tags) {
  return !tags?.length || matchEventTopics(row, tags).length > 0;
}
module.exports = { vocabulary, matchEventTopics, relevant };
