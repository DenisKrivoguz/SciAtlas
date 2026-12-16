// Adapted from research-memory-app catalogSearch, Opportunities, eventTopics and vite.config.
// No dependency on the workspace or historical event data.
const allFormats = "Все форматы";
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
    /искусственн\S* интеллект|машинн\S* обучен|нейросет|artificial intelligence|machine learning|deep learning|geoai|random forest|neural network/iu,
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

// Catalog entries come from organizers with different date and type conventions.
function catalogDate(value) {
  const raw = String(value ?? "").trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(raw);
  const local = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(raw);
  if (!iso && !local) return "";
  const [year, month, day] = iso
    ? iso.slice(1)
    : [local[3], local[2], local[1]];
  const date = [year, month.padStart(2, "0"), day.padStart(2, "0")].join("-");
  const parsed = new Date(date + "T12:00:00Z");
  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().startsWith(date)
    ? date
    : "";
}

const longDate = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
function eventDates(start, end) {
  const first = catalogDate(start);
  if (!first) return "";
  const last = catalogDate(end);
  const date = (value) => new Date(value + "T12:00:00");
  const text =
    last > first
      ? longDate.formatRange(date(first), date(last))
      : longDate.format(date(first));
  return text.replace(/\s*г\.$/u, "").replace(/\s*[–—]\s*/gu, "–");
}

// Older saved listings sometimes contain the full date range only in the organizer's text.
function eventEnd(item) {
  const start = catalogDate(item.start);
  if (!start) return "";
  const end = catalogDate(item.end);
  if (end >= start) return end;
  const [year, month, day] = start.split("-");
  const monthName = [
    "января",
    "февраля",
    "марта",
    "апреля",
    "мая",
    "июня",
    "июля",
    "августа",
    "сентября",
    "октября",
    "ноября",
    "декабря",
  ][Number(month) - 1];
  const pattern = new RegExp(
    "(?:^|[^0-9])0?" +
      Number(day) +
      "\\s*(?:[–—-]|по)\\s*(\\d{1,2})\\s+" +
      monthName +
      "(?:\\s+(\\d{4}))?(?![а-яё])",
    "iu",
  );
  for (const text of [item.title, item.evidence]) {
    const range = pattern.exec(text || "");
    if (!range || (range[2] && range[2] !== year)) continue;
    const candidate = catalogDate(
      year + "-" + month + "-" + range[1].padStart(2, "0"),
    );
    if (candidate >= start) return candidate;
  }
  return "";
}

const internshipSources = [
  { name: "ИТМО", url: "https://intern.itmo.ru/" },
  { name: "ОИЯИ · START", url: "https://uc.jinr.ru/ru/ssp" },
];

function eventExpired(item, today) {
  const lastDay = eventEnd(item) || catalogDate(item.start);
  if (
    lastDay &&
    (lastDay < today ||
      item.kind !== "Стажировка" ||
      !catalogDate(item.deadline))
  )
    return lastDay < today;
  return (
    (catalogDate(item.deadline) || lastDay || item.verifiedOn || "") < today &&
    !rollingIntake(item, today)
  );
}

function rollingIntake(item, today) {
  if (
    item.kind !== "Стажировка" ||
    !["rolling", "by_agreement"].includes(item.intake) ||
    !catalogDate(item.verifiedOn)
  )
    return false;
  const age = Date.parse(today) - Date.parse(item.verifiedOn);
  return age >= 0 && age < 30 * 86400000;
}

function officialLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return "";

    return url.href;
  } catch {
    return "";
  }
}

const eventKinds = [
  ["Мероприятие-спутник", /мероприяти[ея][ -]+спутник|satellite event/i],
  ["Симпозиум", /симпозиум|symposium/i],
  ["Конгресс", /конгресс|congress/i],
  ["Форум", /форум|forum/i],
  ["Конференция", /конференц|conference/i],
  ["Научная школа", /школ|school/i],
  [
    "Стажировка",
    /стажиров|internship|visiting[ -](?:scholar|researcher|scientist|fellow)|research (?:visit|stay)/i,
  ],
  ["Практика", /практика|практики|практику$|полевые практики/i],
  ["Практикум", /практикум|воркшоп|workshop/i],
  ["Семинар", /семинар|seminar/i],
];

// A conference can have a school track alongside its research programme.
function fitsResearchAudience(item) {
  const eligibility = String(item.eligibility || "").toLowerCase();
  const title = String(item.title || "").toLowerCase();
  const academic =
    /уч[её]н|исследовател|аспирант|преподавател|научн[а-яё]* сотрудник|специалист|постдок|researcher|doctoral|faculty/i;
  const pupils =
    /школьник|ученик.{0,12}класс|учащ.{0,12}класс|старшеклассник|high school students/i;
  if (pupils.test(eligibility) && !academic.test(eligibility)) return false;
  if (
    (pupils.test(title) ||
      /школьн[а-яё]* (?:научн[а-яё]* )?конференц/i.test(title)) &&
    !academic.test(eligibility + " " + title)
  )
    return false;
  if (
    !item.studentSearch &&
    /стажиров/i.test(item.kind) &&
    /студент|бакалавр|магистрант|undergraduates/i.test(eligibility) &&
    !academic.test(eligibility)
  )
    return false;
  return true;
}

const eventCountries = {
  RU: "Россия",
  KZ: "Казахстан",
  UZ: "Узбекистан",
  BY: "Беларусь",
  TM: "Туркменистан",
  CN: "Китай",
  VN: "Вьетнам",
  TH: "Таиланд",
  ID: "Индонезия",
  IN: "Индия",
  AM: "Армения",
  KG: "Кыргызстан",
  MN: "Монголия",
};
function eventCountryCode(value) {
  const raw = String(value || "").trim();
  if (/^[a-z]{2}$/i.test(raw)) return raw.toUpperCase();
  const aliases = {
    russia: "RU",
    rus: "RU",
    рф: "RU",
    "российская федерация": "RU",
    kazakhstan: "KZ",
    uzbekistan: "UZ",
    belarus: "BY",
    turkmenistan: "TM",
    china: "CN",
    vietnam: "VN",
    thailand: "TH",
    indonesia: "ID",
    india: "IN",
    armenia: "AM",
    kyrgyzstan: "KG",
    киргизия: "KG",
    mongolia: "MN",
  };
  return (
    Object.keys(eventCountries).find(
      (code) => eventCountries[code].toLowerCase() === raw.toLowerCase(),
    ) || aliases[raw.toLowerCase()]
  );
}
function collectEvents(
  rows,
  { from, through, kind, countries = ["RU"], includePastIntakes = false },
) {
  const events = new Map();
  const pages = new Set();
  for (const item of rows) {
    if (!item?.title || !item.organizer || !item.evidence) continue;
    const countryCode = eventCountryCode(item.countryCode);
    if (!countries.includes(countryCode)) continue;
    const start = catalogDate(item.start),
      deadline = catalogDate(item.deadline);
    const end = eventEnd(item);
    let category = eventKinds.find(([, pattern]) =>
      pattern.test(item.kind),
    )?.[0];
    if (category === "Конференция" || category === "Конгресс") {
      category =
        eventKinds
          .slice(0, 4)
          .find(([, pattern]) => pattern.test(item.title))?.[0] || category;
    }
    if (
      !category ||
      (kind !== "Все форматы" && category !== kind) ||
      !fitsResearchAudience({ ...item, kind: category })
    )
      continue;
    const date =
      start ||
      (["Стажировка", "Научная школа", "Практика", "Практикум"].includes(
        category,
      )
        ? deadline
        : "");
    const sourceUrl = officialLink(item.sourceUrl);
    const today = new Date().toLocaleDateString("sv-SE");
    const rolling =
      !date &&
      (rollingIntake({ ...item, kind: category }, today) ||
        (includePastIntakes &&
          category === "Стажировка" &&
          ["rolling", "by_agreement"].includes(item.intake) &&
          catalogDate(item.verifiedOn)));
    const applicationsInRange =
      category === "Стажировка" &&
      deadline &&
      deadline >= from &&
      deadline <= through;
    if (
      !sourceUrl ||
      (!rolling &&
        !applicationsInRange &&
        (!date || (end || date) < from || date > through))
    )
      continue;
    if (rolling && (through < today || from > today)) continue;
    const title = item.title
      .normalize("NFKC")
      .toLocaleLowerCase("ru")
      .replace(/ё/g, "е")
      .replace(/[^\p{L}\p{N}]/gu, "");
    const key = countryCode + "|" + title + "|" + date;
    const page = countryCode + "|" + sourceUrl + "|" + date;
    if (events.has(key) || pages.has(page)) continue;
    pages.add(page);
    events.set(key, {
      ...item,
      countryCode,
      kind: category,
      start,
      end,
      deadline,
      sourceUrl,
    });
  }
  return [...events.values()].sort((a, b) =>
    (a.start || a.deadline).localeCompare(b.start || b.deadline),
  );
}

const grantSources = [
  {
    id: "ministry",
    label: "Минобрнауки",
    sites: [
      "https://minobrnauki.gov.ru/grants/grants/",
      "https://promote.budget.gov.ru",
    ],
    agency: "Министерство науки и высшего образования РФ",
  },
  {
    id: "rscf",
    label: "РНФ",
    sites: ["https://rscf.ru/contests/"],
    agency: "Российский научный фонд",
  },
  {
    id: "president",
    label: "Президентские гранты",
    sites: ["https://президентскиегранты.рф"],
    agency:
      "Фонд президентских грантов, конкурсы для НКО по науке, образованию и охране окружающей среды",
  },
  {
    id: "innovation",
    label: "ФСИ",
    sites: ["https://fasie.ru"],
    agency: "Фонд содействия инновациям",
  },
  {
    id: "others",
    label: "Другие фонды",
    sites: ["https://rgo.ru", "https://grant.rgo.ru"],
    agency: "Русское географическое общество, исследовательские гранты",
  },
];

function agencyGroup(call) {
  if (
    /президентских грантов|xn--80afcdbalict6afooklqi5o/i.test(
      [call.agency, call.sourceUrl].join(" "),
    )
  )
    return "president";
  if (
    /содействия инновациям|fasie\.ru/i.test(
      [call.agency, call.sourceUrl].join(" "),
    )
  )
    return "innovation";
  if (
    grantSources.some(
      (group) => group.id === call.group && group.id !== "others",
    )
  )
    return call.group;
  if (
    /минобрнауки|министерство науки|minobrnauki/i.test(
      [call.agency, call.sourceUrl].join(" "),
    )
  )
    return "ministry";
  if (
    /РНФ|российский научный фонд|rscf\.ru/i.test(
      [call.agency, call.sourceUrl].join(" "),
    )
  )
    return "rscf";
  return "others";
}
function searchGroups(kind, country) {
  const groups = [];
  const training = ["Стажировка", "Практика", "Научная школа", "Практикум"];
  if (kind === allFormats || !training.includes(kind)) {
    groups.push(
      "Календари университетов, академий наук и профессиональных обществ по выбранным тегам. Ищи также конгрессы, симпозиумы и форумы. Для технических направлений включи IEEE Conference Search и IEEE vTools; уточни авторский взнос на сайте организатора." +
        (country === "RU"
          ? " Наука.рф и science-congress.com: региональные мероприятия-спутники Конгресса молодых учёных; Ломоносов и Конференции.ру для обнаружения с подтверждением у организатора."
          : ""),
    );
  }
  if (kind === allFormats || training.includes(kind)) {
    groups.push(
      "Принимающие лаборатории, программы visiting researcher, академическая мобильность, полевые практики, научные школы и workshops для исследователей. Отдельно ищи открытые наборы и порядок подачи.",
    );
  }
  const startingPoint = {
    AM: "Проверь также календарь Ереванского государственного университета https://www.ysu.am/en/conferences и объявления НАН Армении.",
    KG: "Для наук о Земле проверь также объявления Центрально-Азиатского института прикладных исследований Земли https://caiag.kg/ru/.",
    MN: "Для географии и ДЗЗ проверь также Институт географии и геоэкологии Монгольской академии наук https://igg.ac.mn/en.",
  }[country];
  return startingPoint
    ? groups.map((group) => group + " " + startingPoint)
    : groups;
}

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

function matchEventTopics(item, topics) {
  const assigned = new Set(
    (Array.isArray(item.matchedTopics) ? item.matchedTopics : []).map(key),
  );
  const text = [item.title, item.evidence]
    .filter((value) => typeof value === "string")
    .join(" ")
    .toLocaleLowerCase("ru");
  const words = text.split(/[^\p{L}\p{N}]+/u);
  return topics.filter(
    (tag) =>
      assigned.has(key(tag)) ||
      vocabulary.get(tag)?.test(text) ||
      (key(tag).length < 4
        ? words.includes(key(tag))
        : text.includes(key(tag))),
  );
}

const prompts = {
  "opportunity-search":
    'Работай в стране country/countryCode, по группе источников searchArea, за весь интервал from–through. Ищи на русском, английском и языке страны. Для направлений directions достаточна релевантность любому одному. В requirements укажи только конкретные ограничения допуска или обязательный язык подачи, когда они опубликованы. При отсутствии сведений оставь поле пустым. Проверь сайты нескольких организаторов. Верни только мероприятия с явным совпадением программы хотя бы с одним тегом directions. Укажи совпавшие теги дословно в matchedTopics и название подходящей секции или темы в evidence. Ищи мероприятия с программой для исследователей, преподавателей, постдоков и специалистов. Исключай исключительно школьные конкурсы и олимпиады. Взрослая конференция со школьной секцией подходит. Для стажировок проверь статус заявителя, ограничения по возрасту или степени, содержание работы, принимающую лабораторию и порядок подачи. Исключи наборы только для школьников или студентов. Не выводи условия допуска из отсутствия сведений. Достаточно тематической секции или применения метода. География исследования в теме не ограничивает место проведения. Проверяй объявления вузов, академий наук страны и научных обществ, включая информационные письма PDF. Ищи по обоим календарным годам, когда период переходит через январь. Если выдача узкая, меняй синонимы направлений и проверяй профильные треки многопрофильных форумов. Для России используй агрегаторы Конференции.ру и Ломоносов для обнаружения объявлений, затем проверь программу на сайте организатора. Исключай iTerno и продажу публикаций. Ищи по стране, названия регионов в научной теме не ограничивают географию. Для стажировок, практик и школ проверяй наборы лабораторий, практики вузов, образовательные программы и полевые школы. Включай будущие мероприятия и с закрытым приёмом докладов; различай даты проведения и срок подачи материалов. Для стажировок или школ допустим подтверждённый срок заявки без даты начала. Для стажировки с явно действующей круглогодичной подачей на сайте организатора укажи intake=rolling. Для программы с индивидуальными сроками и действующим способом подачи укажи intake=by_agreement. Отсутствие даты не означает открытый приём. Ищи научные и академические стажировки также для сотрудников и преподавателей. В editionUrl верни проверенную прямую страницу выпуска, желательно официальную русскоязычную версию. Предпочитай постоянную ссылку, прямое письмо или якорь записи общему календарю. В titleRu используй только опубликованное русское название этого выпуска. В venueFull дай полное название фактической площадки с сайта, отдельно от организатора. В fees разбей опубликованные тарифы по категориям участников, укажи суммы с валютой и условия ранней и обычной оплаты. Бесплатное участие указывай только при явном подтверждении. Не смешивай оргвзнос с оплатой публикации. Ищи также актуальное информационное письмо конкретного выпуска (информационное письмо, call for papers, circular, first announcement) на сайте организатора. В informationLetterUrl верни прямую ссылку на найденное письмо в PDF или HTML. Для каждого мероприятия отдельно открой публикационные условия именно его выпуска и информационное письмо. Проверь разделы Publications, Proceedings и Special Issues. Страницы другого года, профили участников и одно лишь упоминание IEEE Xplore не подтверждают индексацию сборника. По публикациям проверь базы publicationIndexes; если список пуст, собери доступные сведения о Scopus, Web of Science, РИНЦ и журналах перечня ВАК. В indexing укажи для каждого найденного издания имя базы, название издания, подтверждающую ссылку и статус: listed — издание есть в официальном каталоге базы, previous — подтверждены только прошлые выпуски, planned — организатор только планирует передачу. Для ВАК указывай только конкретный журнал из официального перечня при подтверждённой связи с этим мероприятием. Не обещай индексацию будущей статьи. Для РИНЦ проверяй полную страницу и информационное письмо: если организатор прямо обещает внесение будущего сборника в РИНЦ, укажи status=announced, ссылку на объявление и сведения об ISBN/eLIBRARY в venue. Одно упоминание ISBN или eLIBRARY не означает РИНЦ. Для других баз различай объявленное включение и подачу на рассмотрение. Если избранные материалы предложат отдельному журналу, заполни selectedJournals: название журнала, краткие условия отбора, стоимость при наличии, указанные организатором категории журнала и ссылка на условия. Не приписывай сборнику базы и категории такого журнала. Без источника оставь пустой массив. Никаких предположений о цене или допуске по отсутствию сведений. В eligibility укажи круг участников. В city укажи только город, в place известное место, в venueShort и organizerShort официальное краткое название площадки и основного организатора. Не выдумывай сокращения. В deadlines отдельная запись для каждого опубликованного срока, в deadline основной срок и в deadlineLabel только его короткое название. При участии IEEE верни точную роль в ieeeRole. Для IEEE Xplore укажи заявленный статус в xploreStatus, например «Планируется передача», и ссылку на условия в xploreUrl. Участие IEEE не подтверждает индексацию. Во всех полях пиши только факты, неизвестные оставляй пустыми. Не добавляй фразы про отсутствие сведений, точного адреса или требований. В applicationUrl укажи прямую HTTPS-ссылку на форму регистрации, а в applicationEmail адрес для подачи, только когда организатор явно указал их для этого выпуска. Оставь пустыми при отсутствии подтверждения. Не придумывай даты. Верни JSON {"events":[{"title":"","organizer":"","kind":"Конференция|Симпозиум|Конгресс|Мероприятие-спутник|Форум|Стажировка|Практикум|Практика|Научная школа|Семинар","city":"","place":"город или онлайн","countryCode":"код ISO выбранной страны","start":"YYYY-MM-DD или пусто","end":"дата окончания YYYY-MM-DD или пусто","intake":"rolling|by_agreement либо пусто","eligibility":"","deadline":"YYYY-MM-DD или пусто","deadlineLabel":"краткое название","deadlines":[{"stage":"abstract|paper|registration|application|theses|materials|decision|final|payment","date":"YYYY-MM-DD"}],"editionUrl":"","titleRu":"","venueFull":"","languages":"рабочие языки","theme":"предмет конференции, до 8 слов","fees":[{"category":"категория участника","amount":"сумма, валюта и условия"}],"venueShort":"","organizerShort":"","requirements":"","ieeeRole":"","xploreStatus":"","xploreUrl":"","matchedTopics":["точный тег из directions"],"informationLetterUrl":"","indexing":[{"name":"Scopus|Web of Science|ВАК|РИНЦ","venue":"название издания","status":"listed|previous|planned|announced","url":"HTTPS-источник"}],"selectedJournals":[{"title":"название журнала","terms":"условия для отобранных работ","url":"официальная HTTPS-ссылка на условия"}],"registrationSource":"официальная HTTPS-ссылка на тарифы либо пусто","fee":"","applicationUrl":"","applicationEmail":"","sourceUrl":"https://официальная страница конкретного выпуска","evidence":"подтверждение по программе или информационному письму"}],"summary":"какие сайты удалось проверить и ограничения поиска"}. Верни проверенные объявления по всему интервалу этой части поиска и из разных городов. Если ни один официальный источник не удалось открыть, верни дополнительное поле error с объяснением.',
  "grant-search":
    'Найди актуальные научные конкурсы и гранты веб-поиском Codex по официальным источникам. Ищи только по ведомству agency из запроса. Начни с officialCatalogs, открой конкретные карточки и объявления ведомства. Для Минобрнауки проверь также отборы на портале Электронный бюджет (организатор Минобрнауки России), включая субсидии организациям на научные проекты. Если не удалось проверить источники, верни поле error с объяснением и calls: []. Указывай только официальные источники конкретных объявлений; приоритет — объявления с открытым приёмом или опубликованным будущим сроком. Открой официальную карточку и доступные вложения, приложи прямые ссылки на положения и формы. Из прочитанных документов извлеки требования и разделы формы. Если прочитать приложение не удалось, оставь documentAnalysis пустым. Различай заявки физических лиц, вузов, малых предприятий и НКО. Включи название, ведомство, номер (если есть), статус приёма, точную дату окончания только если она указана, допустимых заявителей, научные приоритеты, обязательные условия и документы, ссылку на карточку конкурса и отдельную ссылку на положение/формы. Не выводи неофициальные агрегаторы как подтверждение. Исключи конкурсы, где приём закрыт или дедлайн прошёл. Заголовок, дата начала и окончания приёма, дата итогов и требования — короткие факты без вводных про сайт. Даты в ISO. Верни только JSON без markdown: {"searchedAt":"текущая дата","summary":"что было проверено","calls":[{"id":"slug","agency":"...","fees":"размер финансирования","applicationUrl":"","start":"дата начала приёма","title":"...","number":"...","status":"Приём открыт|Будущий конкурс|Срок не подтверждён|Приём закрыт","deadline":"дата или не опубликована","resultDate":"YYYY-MM-DD или пусто","eligibility":"...","priorities":["..."],"requirements":["..."],"documents":["..."],"sourceUrl":"https://официальный-источник","documentsUrl":"https://... или пусто","documentFiles":[{"name":"Название положения или формы","url":"прямая ссылка"}],"documentAnalysis":{"source":"ссылка на прочитанный документ","requirements":["..."],"sections":[{"name":"...","what_to_write":"..."}],"submissionSteps":["..."]},"verifiedAt":"YYYY-MM-DD","caveat":"..."}]}. Верни все подходящие конкурсы, наиболее актуальные первыми; если подходящих открытых конкурсов нет, не заполняй список закрытыми ради количества.',
};
module.exports = {
  prompts,
  eventCountryCode,
  searchGroups,
  grantSources,
  agencyGroup,
  collectEvents,
  matchEventTopics,
  fitsResearchAudience,
  officialLink,
};
