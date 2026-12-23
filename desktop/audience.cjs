const isStudent = (value) => /студент|бакалавр|магистрант/i.test(value || "");
function audienceOf(x) {
  const title = [x.title, x.originalTitle, x.titleRu, x.titleEn]
    .filter(Boolean)
    .map(expandedTitle)
    .join(" ");
  const rules = String(
    x.eligibility ||
      [x.requirements, x.terms, x.evidence]
        .filter(Boolean)
        .join(". ")
        .match(
          /(?:только для|участвовать могут только|к участию приглашаются|участники конференции|только студенты|students only)[^.\n]{0,150}/i,
        )?.[0] ||
      "",
  ).trim();
  const academic =
    /исследовател(?!ьск)|преподавател|сотрудник|специалист(?!ьн)|профессор|все желающие|researchers?|faculty|open to all/i;
  const student =
    /студент|магистрант|бакалавр|обучающ|undergraduate|\bstudents?\b/i;
  const grad = /аспирант|ординатор|postgraduate|doctoral|phd student/i;
  const young =
    /молод[а-яё]* уч[её]н|молод[а-яё]* исследовател|young (?:scientist|researcher)|early career/i;
  const broad = (s) =>
    academic.test(
      s.replace(/молод[а-яё]* исследовател[а-яё]*|young researchers?/gi, ""),
    ) || /уч[её]н/i.test(s.replace(/молод[а-яё]* уч[её]н[а-яё]*/gi, ""));
  const hard = /(?:только|исключительно|ограничен\w*|only|restricted to)/i.test(
    rules,
  );
  if (
    !hard &&
    (broad(rules) ||
      /для всех|без ограничений|студент.{0,32}(?:скидк|бесплатно)|скидк.{0,22}студент/i.test(
        rules,
      ))
  )
    return [];
  const targeted =
    /(?:работ студентов|студенческ[а-яё-]* (?:научн\S* )?(?:конференц|симпозиум|форум|чтени)|(?:конференц\S*|чтения|форум|семинар)\s+(?:для )?(?:студент|аспирант|молод)|student (?:conference|forum|symposium)|conference (?:for|of) (?:young|students)|only for students)/i.test(
      title,
    );
  const s = hard ? rules : rules + " " + (targeted ? title : "");
  if (
    (!hard && broad(s)) ||
    (broad(rules) && !/под руководством|научн[а-яё]* руководител/i.test(rules))
  )
    return [];
  const labels = [];
  if (student.test(s) && !/не (?:только |для )?студент/i.test(s))
    labels.push("Студенты");
  if (grad.test(s)) labels.push("Аспиранты");
  if (young.test(s)) labels.push("Молодые учёные");
  return labels;
}
function eligible(x, roles) {
  const labels = audienceOf(x);
  return (
    !roles ||
    !labels.length ||
    labels.some((l) =>
      l === "Студенты"
        ? isStudent(roles)
        : l === "Аспиранты"
          ? /аспирант|ординатор/i.test(roles)
          : /молодой уч[её]ный/i.test(roles),
    )
  );
}
module.exports = { eligible, audienceOf, isStudent };
// Confirmed edition, https://confhub.ru/rus/event/10649/ . Do not expand unknown acronyms.
function expandedTitle(value) {
  return String(value || "").replace(
    /^(?:II|2(?:-я)?|Вторая)\s+(?:ВНТСК|VNTSK)\s+им(?:ени|\.)?\s*В\.?\s*В\.?\s*Найденко\.?$/iu,
    "II Всероссийская научно-техническая конференция по итогам исследовательских работ студентов архитектурно-строительных специальностей им. В. В. Найденко",
  );
}
module.exports.expandedTitle = expandedTitle;
