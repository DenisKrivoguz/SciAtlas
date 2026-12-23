import { expandedTitle } from "../desktop/audience.cjs";
import type { Entry } from "./model";
type Pair = [string, string];
const areas: Record<string, Pair> = {
  地球系统科学: ["наукам о системе Земли", "Earth System Science"],
  遥感: ["дистанционному зондированию", "Remote Sensing"],
  地理信息科学: ["геоинформатике", "Geographic Information Science"],
  人工智能: ["искусственному интеллекту", "Artificial Intelligence"],
  城市生态学: ["экологии городов", "Urban Ecology"],
  水文学: ["гидрологии", "Hydrology"],
  计算机视觉: ["компьютерному зрению", "Computer Vision"],
  人工智能方法与地球系统科学: [
    "методам искусственного интеллекта в науках о системе Земли",
    "Artificial Intelligence Methods and Earth System Science",
  ],
  地理信息科技成果暨人工智能应用: [
    "достижениям геоинформатики и применению искусственного интеллекта",
    "Advances in Geoinformation Technology and Applications of Artificial Intelligence",
  ],
};
const formats: Record<string, Pair> = {
  大会: ["конференция", "Conference"],
  学术会议: ["научная конференция", "Scientific Conference"],
  会议: ["конференция", "Conference"],
  研讨会: ["семинар", "Workshop"],
  学术研讨会: ["научный симпозиум", "Symposium"],
  研讨班: ["практический семинар", "Training Workshop"],
};
const numeral = (v: string) => {
  if (!v) return 0;
  if (/^\d+$/.test(v)) return Number(v);
  const [a, b] = v.split("十");
  const digit = (n: string) => "零一二三四五六七八九".indexOf(n);
  return b === undefined ? digit(a) : (a ? digit(a) : 1) * 10 + digit(b);
};
const ordinal = (n: number) =>
  n +
  ([11, 12, 13].includes(n % 100)
    ? "th"
    : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th") +
  " ";
// Offline glossary only covers known combinations. Never present a partial match as a translation.
export function glossary(raw: string): Pair | undefined {
  const s = raw.replace(/（/g, "(").replace(/）/g, ")").trim();
  const joint = s.match(
    /^国际城市生态学会中国分会\(SURE-China\)第([一二三四五六七八九十\d]+)届学术研讨会暨城市更新与健康城市[：:]推动绿色与高质量城市发展会议$/,
  );
  if (joint) {
    const n = numeral(joint[1]);
    return [
      n +
        "-й симпозиум SURE-China и конференция «Обновление и оздоровление городов через экологически устойчивое и качественное развитие»",
      ordinal(n) +
        "SURE-China Symposium and Conference on Urban Renewal and Healthy Cities: Promoting Green and High-Quality Urban Development",
    ];
  }
  const m = s.match(
    /^(?:第([一二三四五六七八九十\d]+)届)?([A-Z-]+)?(.+?)(学术研讨会|研讨班|研讨会|学术会议|大会|会议)(?:\s*(\([A-Za-z0-9 -]+\)))?$/,
  );
  if (!m || !Object.hasOwn(areas, m[3])) return;
  const n = numeral(m[1]),
    f = formats[m[4]],
    topic = areas[m[3]],
    suffix = m[5] ? " " + m[5] : "";
  const ru =
    (n ? n + (/конференция/.test(f[0]) ? "-я " : "-й ") : "") +
    f[0] +
    (m[2] ? " " + m[2] : "") +
    " по " +
    topic[0] +
    suffix;
  return [
    ru[0].toUpperCase() + ru.slice(1),
    (n ? ordinal(n) : "") +
      (m[2] ? m[2] + " " : "") +
      f[1] +
      " on " +
      topic[1] +
      suffix,
  ];
}
export function eventNames(x: Entry) {
  const original = x.originalTitle || x.title;
  const pair = glossary(original);
  const ru = x.titleRu || pair?.[0] || (/[а-яё]/i.test(x.title) ? x.title : "");
  const en =
    x.titleEn ||
    pair?.[1] ||
    (/^[\p{Script=Latin}\p{N}\p{P}\p{Z}&+]+$/u.test(original) ? original : "");
  return { original, ru, en, title: expandedTitle(ru || en || original) };
}
export const displayTitle = (x: Entry) =>
  x.group === "events" ? eventNames(x).title : x.title;
export function titleSearch(x: Entry) {
  return x.group === "events"
    ? [...Object.values(eventNames(x)), x.title].join(" ")
    : x.title;
}
