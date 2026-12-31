const { isStudent } = require("./audience.cjs");
const {
  prompts,
  matchEventTopics,
  collectEvents,
  agencyGroup,
  officialLink,
} = require("./catalog.cjs");
const array = (v) => (Array.isArray(v) ? v.filter((x) => x != null) : []);
const txt = (v) => (typeof v === "string" ? v.trim() : "");
const lines = (v) =>
  Array.isArray(v) ? v.map(txt).filter(Boolean).join("\n") : txt(v);
const stage = {
  abstract: "Аннотация",
  paper: "Полная статья",
  registration: "Регистрация",
  application: "Заявка",
  theses: "Тезисы",
  materials: "Материалы",
  decision: "Решение",
  final: "Финальная версия",
  payment: "Оплата",
};
const indexLabel = {
  previous: "прошлые выпуски",
  planned: "планируется подача",
  announced: "заявлено организатором",
  listed: "издание в базе",
};
function instructions(input) {
  const funds = input.group === "funds";
  let p = prompts[funds ? "grant-search" : "opportunity-search"];
  if (funds && input.from < new Date().toLocaleDateString("sv-SE"))
    p = p
      .replace(
        "Исключи конкурсы, где приём закрыт или дедлайн прошёл.",
        "Включи архивные конкурсы с дедлайном в запрошенном периоде.",
      )
      .replace(/если подходящих открытых конкурсов нет[^.]+\./, "");
  if (!input.audience || isStudent(input.audience))
    p = p.replace("школьников или студентов", "школьников");
  return (
    p +
    " Если у организатора есть полное название, запиши его вместо одной аббревиатуры. В eligibility перечисляй категории участников только по условиям организатора. Группа СНО не определяет, кто может участвовать. Для каждого события добавь поле attendance для формата участия, отдельно очное, онлайн, заочное и гибридное. Ищи плату и публикации в письме и на странице выпуска. Если directions пуст, подходят любые научные направления. Учитывай фильтр q и выбранный формат type. Не ограничивайся первыми месяцами и первым тегом. Не пиши вводных и комментариев."
  );
}
function translations(ru, en) {
  const valid = (v) =>
    txt(v).length <= 450 &&
    !/https?:|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(
      txt(v),
    );
  return {
    titleRu: valid(ru) && /[а-яё]/i.test(txt(ru)) ? txt(ru) : "",
    titleEn:
      valid(en) && /[a-z]/i.test(txt(en)) && !/[а-яё]/i.test(txt(en))
        ? txt(en)
        : "",
  };
}
function adapt(data, input, job) {
  const funds = input.group === "funds";
  let list = data.items;
  if (Array.isArray(data.events))
    list = collectEvents(
      data.events
        .filter((x) => typeof x?.title === "string")
        .map((x) => ({
          ...x,
          sourceUrl: officialLink(x.editionUrl) || x.sourceUrl,
          studentSearch: isStudent(input.audience),
        })),
      {
        from: input.from,
        through: input.to,
        countries: [job.code],
        kind: input.format || "Все форматы",
      },
    );
  if (funds && Array.isArray(data.calls)) list = data.calls;
  if (!Array.isArray(list)) throw Error("В ответе нет списка результатов.");
  if (!list.length && data.error) throw Error("Источник недоступен");
  return list
    .filter((x) => x && typeof x.title === "string")
    .map((x) => {
      const doc = x.documentAnalysis || {};
      const publication =
        input.group === "events"
          ? require("./publication.cjs").publication(txt(x.evidence))
          : {};
      const fees = array(x.fees)
        .map((f) =>
          [txt(f.category), txt(f.amount)].filter(Boolean).join(" · "),
        )
        .filter(Boolean);
      const indices = array(x.indexing)
        .filter((i) => indexLabel[i.status] && officialLink(i.url))
        .map((i) =>
          [txt(i.name), txt(i.venue), indexLabel[i.status]]
            .filter(Boolean)
            .join(" · "),
        );
      const dates = array(x.deadlines).filter(
        (d) =>
          Object.hasOwn(stage, d.stage) &&
          /^\d{4}-\d\d-\d\d$/.test(d.date) &&
          Number.isFinite(Date.parse(d.date)) &&
          new Date(d.date).toISOString().startsWith(d.date),
      );
      const topics = matchEventTopics(
        {
          ...x,
          matchedTopics: array(x.matchedTopics).filter(
            (t) => typeof t === "string",
          ),
        },
        input.topics || [],
      );
      const links = [
        ...array(x.extraLinks).map((r) => [r.title, r.url]),
        ["Информационное письмо", x.informationLetterUrl],
        ["Документация", x.documentsUrl],
        ["Тарифы", x.registrationSource],
        ["IEEE Xplore", x.xploreUrl],
        ...array(x.documentFiles).map((f) => [f.name, f.url]),
        ...array(x.indexing).map((i) => [i.name, i.url]),
        ...array(x.selectedJournals).map((i) => [i.title, i.url]),
      ];
      return {
        ...x,
        title: txt(x.titleRu) || x.title,
        ...(input.group === "events"
          ? {
              originalTitle: txt(x.originalTitle) || x.title,
              ...translations(
                txt(x.titleRu) || x.translationRu,
                txt(x.titleEn) || x.translationEn,
              ),
            }
          : {}),
        countryCode: x.countryCode || (funds ? job.code : ""),
        source: x.sourceUrl || x.source,
        host: x.organizer || x.agency || x.host,
        kind: x.kind || (funds ? "Конкурс" : ""),
        city: txt(x.city),
        venue: txt(x.venueFull) || txt(x.venue),
        hostShort: txt(x.organizerShort) || txt(x.hostShort),
        place: x.city || x.place,
        apply: x.applicationUrl || x.apply,
        email: x.applicationEmail || x.email,
        agency: funds
          ? agencyGroup({
              ...x,
              agency: x.agency || x.host,
              sourceUrl: x.sourceUrl || x.source,
            })
          : "",
        proceedings: x.proceedings,
        fees: fees.join("\n") || txt(x.fees) || x.fee,
        indexing: [
          ...new Set(
            [...indices, txt(x.indexing), publication.indexing]
              .filter(Boolean)
              .join("\n")
              .split("\n"),
          ),
        ].join("\n"),
        indexHistory: txt(x.indexHistory) || publication.indexHistory,
        ieeeRole: txt(x.ieeeRole) || publication.ieeeRole,
        xploreStatus: txt(x.xploreStatus) || publication.xploreStatus,
        journals: array(x.selectedJournals)
          .map((i) => [txt(i.title), txt(i.terms)].filter(Boolean).join(" · "))
          .join("\n"),
        evidence:
          txt(x.evidence) ||
          (funds && x.agency ? [x.agency, x.title, x.deadline].join(" ") : ""),
        terms: txt(x.terms) || lines(x.requirements),
        requirements: lines(doc.requirements) || lines(x.requirements),
        documents: lines(x.documents),
        steps: lines(doc.submissionSteps),
        priorities: lines(x.priorities),
        matchedTopics: topics,
        theme: txt(x.theme) || topics.join(", "),
        languages: lines(x.languages),
        attendance:
          txt(x.attendance) ||
          require("./facts.cjs").facts(txt(x.terms) + " " + txt(x.evidence))
            .attendance,
        abstractDue:
          dates.find((d) => d.stage === "abstract")?.date || x.abstractDue,
        paperDue: dates.find((d) => d.stage === "paper")?.date || x.paperDue,
        dates: require("./facts.cjs").mergeDates(
          array(x.dates).filter(
            (d) =>
              typeof d?.label === "string" && /^\d{4}-\d\d-\d\d$/.test(d.date),
          ),
          dates
            .filter((d) => !["abstract", "paper"].includes(d.stage))
            .map((d) => ({ label: stage[d.stage], date: d.date })),
        ),
        references: links
          .filter(([title, url]) => txt(title) && officialLink(url))
          .map(([title, url]) => ({ title: txt(title).slice(0, 120), url }))
          .slice(0, 20),
      };
    });
}
module.exports = { instructions, adapt, translations };
