const vocabulary = new Map([
  [
    "ГИС",
    /\bGIS\b|(?:^|[^а-я])гис(?:$|[^а-я])|геоинформ|geoinform|геопространств|geospatial|địa tin học|地理信息科学/iu,
  ],
  [
    "ДЗЗ",
    /(?:^|[^а-я])дзз(?:$|[^а-я])|remote sensing|дистанционн\S* зондирован|landsat|sentinel[- ]?\d|спутников\S* (?:данн|с[ъь][её]м)|\bASTER\b/iu,
  ],
  [
    "Искусственный интеллект",
    /искусственн\S* интеллект|машинн\S* обучен|нейросет|\bai\b|(?:^|[^а-я])ии(?:$|[^а-я])|artificial intelligence|machine learning|deep learning|geoai|random forest|neural network|computer vision|компьютерн\S* зрени|pattern recognition|распознаван\S* образов|multi[- ]?agent systems|многоагентн\S* систем|计算机视觉/iu,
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

// Indexed by the same labels as the profile. Matching and search use one lexicon.
const localTerms = {
  CN: [
    "地理信息系统",
    "遥感",
    "人工智能",
    "水文",
    "景观",
    "土地覆盖",
    "土壤",
    "城市",
    "气候",
    "农学",
    "数字孪生",
    "生态",
    "地质",
    "地理",
    "生物学",
    "医学",
    "化学",
    "经济",
    "物理",
    "数学",
    "教育",
  ],
  VN: [
    "hệ thống thông tin địa lý",
    "viễn thám",
    "trí tuệ nhân tạo",
    "thủy văn",
    "cảnh quan",
    "lớp phủ đất",
    "thổ nhưỡng",
    "đô thị",
    "khí hậu",
    "nông học",
    "bản sao số",
    "sinh thái",
    "địa chất",
    "địa lý",
    "sinh học",
    "y học",
    "hóa học",
    "kinh tế",
    "vật lý",
    "toán học",
    "giáo dục",
  ],
  AM: [
    "աշխարհագրական տեղեկատվական համակարգեր",
    "հեռազննում",
    "արհեստական բանականություն",
    "ջրաբան",
    "լանդշաֆտ",
    "հողածածկ",
    "հողագիտ",
    "քաղաքային",
    "կլիմա",
  ],
  KZ: [
    "геоақпарат",
    "қашықтықтан зондтау",
    "жасанды интеллект",
    "гидрология",
    "ландшафт",
    "жер жамылғысы",
    "топырақ",
    "қалалық",
    "климат",
  ],
  UZ: [
    "geoinformatika",
    "masofadan zondlash",
    "sun’iy intellekt",
    "gidrologiya",
    "landshaft",
    "yer qoplami",
    "tuproq",
    "shahar",
    "iqlim",
  ],
};
// Fixed positions for the translations above, independent of vocabulary order.
const labels = [
  "ГИС",
  "ДЗЗ",
  "Искусственный интеллект",
  "Гидрология",
  "Ландшафтоведение",
  "Земной покров",
  "Почвоведение",
  "Урбанистика",
  "Климатология",
  "Агрономия",
  "Цифровые двойники",
  "Экология",
  "Геология",
  "География",
  "Биология",
  "Медицина",
  "Химия",
  "Экономика",
  "Физика",
  "Математика",
  "Педагогика",
];
function nativeTopic(tag, code) {
  const i = labels.findIndex((l) => key(l) === key(tag));
  return localTerms[code]?.[i] || "";
}
for (const [i, label] of labels.entries()) {
  const re = vocabulary.get(label);
  const terms = Object.values(localTerms)
    .map((x) => x[i])
    .filter(Boolean);
  if (label === "Урбанистика")
    terms.push(
      "города и кризис",
      "городск\\S* трансформац",
      "cities and cris",
      "city planning",
    );
  const expanded = new RegExp([re.source, ...terms].join("|"), "iu");
  vocabulary.set(label, expanded);
  patterns.set(key(label), expanded);
}
const secondary = [
  "ГИС",
  "ДЗЗ",
  "Искусственный интеллект",
  "Биология",
  "География",
  "Экономика",
  "Экология",
  "Физика",
  "Химия",
  "Педагогика",
];
function affinity(row, tags = [], primary = []) {
  if (!tags.length) return { tier: "matching", hits: [] };
  const hits = matchEventTopics(row, tags);
  const title = matchEventTopics(
    {
      title: row.title,
      titleEn: row.titleEn,
      originalTitle: row.originalTitle,
      titleRu: row.titleRu,
    },
    tags,
  );
  const strong = primary.length
    ? primary
    : tags.filter((t) => !secondary.some((x) => key(x) === key(t)));
  const focus = strong.length ? strong : tags;
  const direct =
    title.some((t) => focus.includes(t)) ||
    (!primary.length &&
      title.some((t) =>
        ["ГИС", "ДЗЗ", "Искусственный интеллект"].includes(t),
      )) ||
    (hits.some((t) => focus.includes(t)) &&
      hits.length >= 2 &&
      (!title.length || title.some((t) => !secondary.includes(t))));
  return {
    tier: direct ? "matching" : hits.length ? "related" : "other",
    hits: direct && title.length ? title : hits,
  };
}
Object.assign(module.exports, { nativeTopic, affinity });
