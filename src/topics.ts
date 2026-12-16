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
    /искусственн\S* интеллект|машинн\S* обучен|нейросет|machine learning|deep learning|geoai|random forest|neural network/iu,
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
  ["Урбанистика", /урбан|\burban|городск|свечение город/iu],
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
export function topics(papers: string[]) {
  return Array.from(vocabulary)
    .map(([label, re]) => ({
      label,
      count: papers.filter((t) => re.test(t)).length,
    }))
    .filter((t) => t.count)
    .sort((a, b) => b.count - a.count)
    .map((t) => t.label);
}
