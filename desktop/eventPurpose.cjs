// Re-evaluate on every update. An attached letter can turn a forum into a
// publication opportunity. Silence about a fee or an index proves nothing.
const types = [
  [
    "Спутник",
    /^спутник$|мероприяти[ея][\s–—-]+спутник|событи[ея][\s–—-]+спутник|satellite (?:event|meeting)|companion event/i,
  ],
  ["Форум", /форум|\bforum\b|论坛|diễn đàn/i],
  [
    "Выставка",
    /выставк|экспо(?!н|р)|ярмарк|expo\b|exhibition|trade fair|展览|博览会|triển lãm/i,
  ],
  ["Конгресс", /конгресс|\bcongress\b/i],
  ["Саммит", /саммит|\bsummit\b/i],
  [
    "Встреча",
    /нетворкинг|митап|networking event|meetup|встреча с партн[её]рами/i,
  ],
  ["Фестиваль", /фестивал|\bfestival\b/i],
  ["Хакатон", /хакатон|hackathon/i],
];
const visitTypes = ["Все виды", ...types.map(([label]) => label), "Другое"];
function visitKind(x) {
  if (x.kind === "Спутник") return "Спутник";
  const name = [x.title, x.originalTitle, x.titleRu, x.titleEn, x.kind]
    .filter(Boolean)
    .join(" ");
  return types.find(([, re]) => re.test(name))?.[0] || "Другое";
}
function forVisitors(x) {
  if (x.group && x.group !== "events") return false;
  const name = [x.title, x.originalTitle, x.titleRu, x.titleEn, x.kind]
    .filter(Boolean)
    .join(" ");
  const text = [
    x.submission,
    x.evidence,
    x.requirements,
    x.terms,
    x.eligibility,
    x.deadlineLabel,
    x.fees,
    x.theme,
  ]
    .filter(Boolean)
    .join(". ");
  const programme = visitKind(x) !== "Другое";
  if (
    !programme &&
    !/деловая программа|выставка.презентация|стенд экспонента|билет посетителя|выставочн.{0,12}стенд|программа для посетителей|встречи с экспонентами|exhibitor registration|networking event|visitor pass/i.test(
      text,
    )
  )
    return false;
  if (
    x.proceedings?.kind ||
    x.proceedings?.price ||
    x.proceedings?.included ||
    x.abstractDue ||
    x.paperDue ||
    x.coreRank ||
    x.ccfRank ||
    x.xploreStatus ||
    (x.indexing &&
      !/не (?:указан|подтвержден|предусмотр)|нет сведений|unknown/i.test(
        x.indexing,
      ) &&
      /ринц|scopus|web of science|compendex|сборник/i.test(x.indexing)) ||
    x.dates?.some((d) =>
      /тезис|стать|аннотаци|доклад|материалы|abstract|full paper/i.test(
        d?.label,
      ),
    )
  )
    return false;
  const positive = [name, text]
    .join(". ")
    .split(/[.!?;\n]+/)
    .filter(
      (s) =>
        !/(?:не (?:будет |будут |предусмотрен[аоы]? )?(?:предусмотр|публику|принима|издан|издава|проводится)|без публикаци|нет (?:сборник|публикаци)|no proceedings|not published)/i.test(
          s,
        ),
    )
    .join(". ");
  return !/сборник (?:научных )?(?:статей|тезисов|трудов|материалов)|публикаци[яию] (?:научных )?(?:тезисов|материалов|статей|докладов)|(?:при[её]м|подач[аи]|представлени[ея]|загрузк[аи]|отправк[аи]|подать|направить|прислать).{0,35}(?:тезис|стат[ье]|аннотац|рукопис|научн.{0,10}доклад)|(?:тезис|статьи|доклады).{0,30}(?:принимаются|опублик|сборник)|call for (?:papers|abstracts)|(?:paper|abstract) submission|conference proceedings|征文通知|论文集/i.test(
    positive,
  );
}
module.exports = { forVisitors, visitKind, visitTypes };
