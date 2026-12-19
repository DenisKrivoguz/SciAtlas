const test = require("node:test");
const assert = require("node:assert/strict");
const { settlement, resolveCity, distance } = require("../desktop/places.cjs");
const { hotels } = require("../desktop/travel.cjs");
const { announcements, queries } = require("../desktop/discover.cjs");
const { annualJobs, plan } = require("../desktop/search.cjs");
const { readConditions } = require("../desktop/funds.cjs");
const { inspect, facts } = require("../desktop/facts.cjs");
const { affinity } = require("../desktop/topicMatch.cjs");
const { rotateJobs, candidates } = require("../android/compact.cjs");
const criteria = {
  group: "events",
  type: "Все форматы",
  countries: ["RU", "CN", "VN", "AM"],
  from: "2027-01-01",
  to: "2027-12-31",
  topics: ["Биология", "Урбанистика", "ДЗЗ"],
};

test("Country searches use native terms and no named Armenian host", () => {
  const jobs = annualJobs(criteria);
  assert.equal(jobs.length, 4);
  assert.ok(
    jobs.every((x) => x.from === criteria.from && x.to === criteria.to),
  );
  assert.doesNotMatch(
    jobs.find((x) => x.code === "AM").guide,
    /ysu\.am|ЕГУ|Ереванск/i,
  );
  for (const [code, term] of [
    ["CN", "遥感"],
    ["VN", "viễn thám"],
    ["AM", "քաղաքային"],
  ]) {
    const rows = queries({ code }, criteria);
    assert.ok(rows.some((x) => x.includes(term)));
    assert.ok(rows.some((x) => x.includes("filetype:pdf")));
  }
  assert.equal(
    plan({ ...criteria, group: "funds", type: "Гранты" })[0].name,
    "РНФ",
  );
});
test("Adjacent disciplines are distinct from primary subjects and unrelated results", () => {
  const rank = (title) => affinity({ title }, criteria.topics).tier;
  assert.equal(rank("Диалоги между биологией и медициной"), "related");
  assert.equal(
    rank("Модернизация в условиях формирования нового мирового порядка"),
    "other",
  );
  assert.equal(
    rank("Антропологические перспективы городских трансформаций"),
    "matching",
  );
  assert.equal(rank("Hội thảo đô thị"), "matching");
  assert.equal(rank("遥感大会"), "matching");
  assert.equal(
    affinity({ title: "Биология" }, criteria.topics, ["Биология"]).tier,
    "matching",
  );
  assert.equal(
    candidates(
      [
        { title: "ДЗЗ", url: "https://alisa.yandex.ru/" },
        { title: "遥感大会", url: "https://example.org/c" },
      ],
      criteria,
      new Set(),
    ).length,
    1,
  );
});
test("Institutional listings yield same-origin candidates without duplicate anchor fragments", () => {
  const links = announcements(
    '<a href="/summit">Конференция по гидрологии</a><a href="/summit#fees">Конференция по гидрологии</a><a href="https://other.invalid">Конференция по географии</a>',
    "https://lab.invalid/all",
    "events",
  );
  assert.deepEqual(
    links.map((x) => x.url),
    ["https://lab.invalid/summit"],
  );
  assert.equal(
    announcements(
      '<a href="/call">Thông báo tiếp nhận hồ sơ đề tài</a>',
      "https://example.org",
      "funds",
    ).length,
    1,
  );
});
test("A detail page can supply venue and link to submission terms in another language", async () => {
  const base = "https://example.org/conf";
  const page =
    '<script type="application/ld+json">{"@type":"Event","location":{"name":"Hub","geo":{"latitude":55.1,"longitude":62.2}}}</script><a href="/conditions">Participation formats and deadlines</a>';
  const result = await inspect(
    base,
    new AbortController().signal,
    page,
    [],
    async (src) => ({
      src,
      data: "Abstract deadline: 8 May 2027. Abstracts of about 250 words.",
      mime: "text/html",
    }),
  );
  assert.equal(result.location, "55.1, 62.2");
  assert.equal(result.dates[0].date, "2027-05-08");
  assert.match(result.submission, /250/);
  assert.deepEqual(
    facts("报名截止2027年4月12日。 Hạn nộp toàn văn 03/03/2027.").dates,
    [
      { label: "Регистрация", date: "2027-04-12" },
      { label: "Полная статья", date: "2027-03-03" },
    ],
  );
});
test("Grants expose the conditions found in documentation", () => {
  const terms = readConditions(
    "К участию допускаются исследователи. Размер гранта до 3 млн рублей в год. Иностранный партнёр обязателен.",
  );
  assert.match(terms.eligibility, /исследователи/);
  assert.match(terms.fees, /3 млн/);
  assert.match(terms.partner, /партнёр/);
});
test("Mobile search advances across sources and resets after changing criteria", () => {
  const db = new Map(),
    storage = {
      getItem: (k) => db.get(k),
      setItem: (k, v) => db.set(k, v),
      removeItem: (k) => db.delete(k),
    };
  const fresh = () => annualJobs(criteria);
  rotateJobs(storage, criteria, fresh()).advance();
  const more = fresh();
  rotateJobs(storage, criteria, more);
  assert.equal(more[0].code, "CN");
  const reset = fresh();
  rotateJobs(storage, { ...criteria, q: "new" }, reset).finish();
  assert.equal(reset[0].code, "RU");
  assert.equal(db.size, 0);
});
test("City lookup rejects stations, distinguishes namesakes and does not infer a city from its region", async () => {
  const payload = [
    "",
    [
      ["s1", "Мирный"],
      ["c2", "Мирный", "Якутия", "mirny"],
      ["c3", "Мирный", "Архангельская область", "mirny"],
    ],
  ];
  assert.throws(() => settlement(payload, "Мирный"), /регион/);
  assert.equal(
    (
      await resolveCity(
        "Мирный, Якутия",
        () => [],
        async () => JSON.stringify(payload),
      )
    )[0],
    2,
  );
  assert.deepEqual(
    await resolveCity(
      "Онлайн",
      () => [],
      async () => assert.fail(),
    ),
    [],
  );
  assert.equal(distance([55, 61], [55, 61]), 0);
  assert.equal(distance("", ""), undefined);
});
test("Hotel sorting uses venue coordinates and preserves foreign currency and stay dates", () => {
  const start = "2027-03-01",
    end = "2027-03-04";
  const html =
    '<meta property="og:url" content="https://101hotels.com/test/city?in=01.03.2027&amp;out=04.03.2027">' +
    [44, 45]
      .map(
        (n) =>
          '<div itemtype="https://schema.org/Hotel"><span itemprop="name">Hotel ' +
          n +
          '</span><a href="/test/city/' +
          n +
          '.html" class="price-value-link"></a><meta itemprop="latitude" content="' +
          n +
          '"><meta itemprop="longitude" content="50"><b data-price-currency="AMD" data-price-value="1000"></b></div>',
      )
      .join("");
  const rows = hotels(html, start, end, "test/city", "45,50");
  assert.equal(rows[0].title, "Hotel 45");
  assert.equal(rows[0].currency, "AMD");
  assert.match(rows[0].url, /out=04.03.2027/);
  assert.deepEqual(hotels(html, start, "2027-03-06", "test/city", "45,50"), []);
});
