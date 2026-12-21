// Treat conference proceedings, previous editions and selected journal papers
// as separate claims. A platform or ISBN on its own is not an index.
const sources = [
  [
    "РИНЦ",
    /(?:^|[^\p{L}])(?:р\s*и\s*н\s*ц|российск\p{L}* индекс\p{L}* научн\p{L}* цитирован\p{L}*|rinc|russian science citation index)(?!\p{L})/iu,
  ],
  ["Scopus", /\bscopus\b|scopus(?=[\u3400-\u9fff])/i],
  ["Web of Science", /\b(?:web of science|wos|cpci(?:-s|-ssh)?)\b/i],
  ["EI Compendex", /\b(?:ei\s*compendex|compendex)\b|ei核心/i],
];
const book =
  /сборник|материал\p{L}* (?:[\p{L}-]+ ){0,3}(?:конференц|симпозиум|конгресс|форума)|труд[а-я]* конференц|публикация материалов|тезис[а-я]+|proceedings|accepted (?:and presented )?papers|conference papers|论文集|录用论文|kỷ yếu/iu;
const journal =
  /журнал|избранн\p{L}* стат|отобранн\p{L}* стат|journal|selected papers|special issue|期刊/iu;
const past =
  /прошл|предыдущ|ранее|previous|last year|in the past|historical|past (?:editions|years|proceedings)|往届|历届|20\d\d\s*[-–—]\s*20\d\d\s*年|已连续/i;
const negative =
  /не (?:буд[еу]т |планируется |подлежит )?(?:индекс|разме[щс]|переда|включ|предусмотр|планир|вход|подтверж|гарант|направл)|без (?:размещения|индексации|включения)|not (?:be |been )?(?:indexed|included|submit|publish|guaranteed)|will not|no guarantee|不保证|未被|不收录/i;
const planned =
  /планиру|направ(?:ят|ить|ляться|лен[аоы]?\s+(?:в|на|для))|переда(?:дут|ть|ны)|рассмотр|submitted|submission (?:to|for)|for consideration|proposed|will (?:be )?(?:sent|submit)|拟|提交|送交/i;
const indexed =
  /индекс|внесени|внес[её]н|включ|разме[щс]|загруж|зарегистрир|регистраци[яию] в|вход[ия]т|войд[еёу]т|в баз[еу]|публику|опублик|издан|index(?:ed|ing)|indexation|inclusion|included|检索|收录|lập chỉ mục/i;
function publication(text) {
  const current = new Map(),
    history = new Set();
  let xploreStatus = "",
    ieeeRole = "",
    last = "";
  const clean = text
    .normalize("NFKC")
    .replace(/\u00ad/g, "")
    .replace(/(\p{L})-\s+(?=\p{Ll})/gu, "$1")
    .replace(/\s+/g, " ");
  for (const raw of clean.split(
    /[。！？；]|[.!?;]\s+|,\s+(?=(?:а |и )?(?:лучшие|отобранные|избранные|selected |extended ))/i,
  )) {
    const s = raw.trim();
    if (!s) continue;
    const previous = last;
    last = s;
    if (
      !/IEEE|ринц|р\s+и\s+н\s+ц|российск\p{L}* индекс|rinc|russian science citation|scopus|web of science|\bwos\b|cpci|compendex|ei核心/iu.test(
        s,
      )
    )
      continue;
    if (
      !past.test(s) &&
      !negative.test(s) &&
      !/not (?:co-)?sponsored|not affiliated/i.test(s)
    ) {
      if (
        /(?:co[- ]?)?sponsored by (?:the )?IEEE\b|IEEE (?:technically )?(?:co[- ]?)?sponsored (?:conference|event)|由IEEE.{0,30}主办/i.test(
          s,
        )
      )
        ieeeRole = "Поддержка конференции";
      else if (
        /(?:co[- ]?)?organi[sz]ed by (?:the )?IEEE\b|организатор.{0,30}\bIEEE\b/i.test(
          s,
        )
      )
        ieeeRole = "Организатор";
    }
    for (const [name, re] of [...sources, ["IEEE Xplore", /IEEE\s+Xplore/i]]) {
      const hit = re.exec(s);
      if (!hit) continue;
      const before = s.slice(0, hit.index);
      const local = before.slice(-340) + s.slice(hit.index, hit.index + 105);
      const prev = previous.slice(-260);
      // Attach a short follow-up such as “Индексация — РИНЦ” to its subject.
      const follow =
        !book.test(local) &&
        book.test(prev) &&
        !journal.test(prev) &&
        !negative.test(prev) &&
        s.length < 260;
      const context = follow ? prev + ". " + local : local;
      if (negative.test(context)) continue;
      if (
        name === "РИНЦ" &&
        /постатейное размещение не предусмотрено|без постатейного|только метаданные сборника/i.test(
          context,
        )
      )
        continue;
      const ref = before.slice(-340);
      const lastMatch = (pattern) =>
        [...ref.matchAll(new RegExp(pattern.source, pattern.flags + "g"))].at(
          -1,
        )?.index ?? -1;
      if (
        lastMatch(journal) > lastMatch(book) ||
        journal.test(
          s
            .slice(hit.index + hit[0].length, hit.index + hit[0].length + 28)
            .split(/[,;·]/)[0],
        )
      )
        continue;
      const hasSubject = book.test(context);
      const explicit =
        /индексация\s*(?:(?:материалов|статей)\s*)?[:—–-]|внесением в базу данных РИНЦ|(?:материал|стать|публикац).{0,55}(?:в (?:баз[еу] )?РИНЦ|включен.{0,14}РИНЦ)|(?:paper |conference )?indexing\s*[:—-]|(?:индексируется|индексируются) в РИНЦ/i.test(
          local,
        );
      if (!(
        hasSubject ||
        explicit ||
        (name === "IEEE Xplore" &&
          /publication|submitted|论文|出版/i.test(local))
      ))
        continue;
      if (!(
        planned.test(local) ||
        indexed.test(local) ||
        /сборник[а-я]* (?:в )?РИНЦ|сборник[^.]{0,80}\(РИНЦ(?![а-яё])|сборник[^.]{0,70}eLibrary\.ru\s*\(РИНЦ/i.test(
          local,
        )
      ))
        continue;
      if (past.test(context)) {
        history.add(name);
        continue;
      }
      const status = planned.test(local)
        ? "планируется подача"
        : "заявлено организатором";
      if (name === "IEEE Xplore") xploreStatus = status;
      else if (!current.has(name) || planned.test(local))
        current.set(name, status);
    }
  }
  return {
    indexing: [...current].map(([n, s]) => n + " · " + s).join("\n"),
    indexHistory: [...history].join(" · "),
    xploreStatus,
    ieeeRole,
  };
}
module.exports = { publication };
