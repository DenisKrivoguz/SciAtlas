const test = require("node:test");
const assert = require("node:assert/strict");
const { parseRates, inRub } = require("../desktop/exchange.cjs");
const { candidateURL } = require("../desktop/search.cjs");
const { facts, inspect } = require("../desktop/facts.cjs");
const { computer, easy } = require("../desktop/calls.cjs");
const { parse } = require("../desktop/international.cjs");
const input = { countries: ["KZ", "CN"], from: "2027-01-01", to: "2027-12-31" };
test("foreign prices respect nominal and keep original values, unknown currencies stay foreign", () => {
  const fx = parseRates(
    '<ValCurs Date="11.12.2026"><Valute ID="a"><CharCode>AMD</CharCode><Nominal>100</Nominal><Value>22,4567</Value></Valute></ValCurs>',
  );
  const row = { amount: 10000, currency: "AMD", leg: "hotel" };
  assert.deepEqual(inRub(row, fx), {
    ...row,
    amount: 2245.67,
    original: 10000,
    originalCurrency: "AMD",
    rateDate: "2026-12-11",
    currency: "RUB",
    estimate: true,
  });
  assert.equal(inRub(row, {}), row);
  assert.equal(inRub({ ...row, stale: true }, fx).currency, "AMD");
  assert.equal(inRub(inRub(row, fx), fx).amount, 2245.67);
  assert.throws(() => parseRates("<html>error</html>"));
});
test("search respects site constraints and skips social and travel pages", () => {
  for (const url of [
    "https://zhuanlan.zhihu.com/p/1",
    "https://www.tripadvisor.com/1",
    "https://google.com/",
  ])
    assert.equal(candidateURL(url), false);
  assert.equal(candidateURL("https://x.ru.net", "site:ru conference"), false);
  assert.equal(candidateURL("https://x.edu.kz", "site:edu.kz"), true);
});
test("IEEE and Xplore do not imply Scopus; prior years, journals and negations don't count", () => {
  assert.equal(
    facts("IEEE conference. Keynote speaker, IEEE Fellow.").xploreStatus,
    "",
  );
  const f = facts(
    "Accepted papers will be submitted to IEEE Xplore. Previous proceedings were indexed by Scopus.",
  );
  assert.match(f.xploreStatus, /планируется/);
  assert.equal(f.indexing, "");
  assert.equal(
    facts("Proceedings will not be indexed in Scopus.").indexing,
    "",
  );
  assert.match(
    facts("论文集将提交Scopus检索。").indexing,
    /Scopus · планируется/,
  );
});
test("EasyChair country lists require a meeting date; use the call to reach the website", async () => {
  const page =
    '<title>CFPs in China</title><tr><td><a href="/cfp/abc27">ABC</a></td><td>IEEE Conference on Hydrology</td><td>Beijing</td><td>April 20, 2027</td><td>May 2, 2027</td><td>water</td></tr>';
  const [row] = easy(page, "CN", { ...input, topics: ["Гидрология"] });
  assert.equal(row.start, "2027-05-02");
  assert.equal(row.deadline, "2027-04-20");
  assert.equal(easy(page.replace("May 2, 2027", ""), "CN", input).length, 0);
  assert.equal(easy(page, "CN", { ...input, topics: ["Геология"] }).length, 0);
  const res = await inspect(
    row.sourceUrl,
    new AbortController().signal,
    '<td>Conference web page</td><td><a href="https://example.org/cfp">web</a></td>',
    [],
    async (src) => ({
      mime: "text/html",
      src,
      data: "Proceedings will be submitted to Scopus.",
    }),
  );
  assert.match(res.indexing, /Scopus/);
});
test("CCF calendar uses venue country, handles month boundaries, drops dubious and out-of-scope dates", () => {
  const c = {
    link: "https://example.org/meeting",
    place: "Beijing, China",
    date: "March 30-April 3, 2027",
    timeline: [{ deadline: "2026-11-02 12:00:00" }],
  };
  const value = JSON.stringify([
    {
      title: "TS",
      description: "Conference on GIS",
      confs: [
        c,
        { ...c, date: "TBD" },
        { ...c, place: "London, UK" },
        { ...c, date: "March 1, 2025" },
      ],
    },
  ]);
  const a = computer(value, input);
  assert.equal(a.length, 1);
  assert.equal(a[0].end, "2027-04-03");
  assert.equal(a[0].dates[0].date, "2026-11-02");
});
test("Kazakhstan uses the announcement's dates and filters unrelated topics", () => {
  const h =
    "<title>Программа</title> Международная конференция «Гидрология горных рек» с 12 по 15 мая 2027 года в городе Алматы";
  const rows = (topics) =>
    parse(h, "https://example.kz/meeting", "Пример", "KZ", {
      ...input,
      topics,
    });
  assert.equal(rows(["Гидрология"])[0].end, "2027-05-15");
  assert.equal(rows(["Почвоведение"]).length, 0);
});
test("new events appear before a slow catalogue finishes and before detail fetch", async (t) => {
  const engine = require("../desktop/engine.cjs"),
    search = require("../desktop/search.cjs"),
    info = require("../desktop/facts.cjs");
  const rows = [],
    raw = {
      title: "Conference on GIS",
      sourceUrl: "https://example.com/abc",
      countryCode: "CN",
      evidence: "GIS 2027",
      start: "2027-03-01",
    };
  t.mock.method(search, "supplements", async (i, signal, emit) => {
    emit([raw]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].indexing, "");
    return [raw];
  });
  t.mock.method(info, "enrich", async (batch, signal, notify) => {
    batch[0].indexing = "Scopus";
    notify(batch[0]);
  });
  const out = [];
  await engine.directStream(
    { ...input, group: "events" },
    new AbortController().signal,
    out,
    [],
    (m) => {
      if (m.items) rows.push(...structuredClone(m.items));
    },
  );
  assert.equal(out.length, 1);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].indexing, "Scopus");
});
test("proceedings statements in Russian can span sentences and appear in lists", () => {
  for (const text of [
    "Материалы конференции будут изданы отдельным сборником. Его разместят в РИНЦ.",
    "Регистрация в eLibrary.ru с внесением в базу данных РИНЦ.",
    "Публикации в сборниках РИНЦ.",
    "Сборник трудов (РИНЦ).",
    "Индексация материалов: РИНЦ.",
    "Сборник будет включен в Российский индекс научного цитирования.",
  ])
    assert.match(facts(text).indexing, /РИНЦ/, text);
  const x = facts(
    "По итогам будет выпущен сборник. Индексация: РИНЦ, Scopus и WoS.",
  );
  for (const name of ["РИНЦ", "Scopus", "Web of Science"])
    assert.ok(x.indexing.includes(name), name);
});
test("past editions, platforms and selected journal articles are not current proceedings", () => {
  for (const t of [
    "Сборник будет размещён на eLibrary.ru.",
    "Тезисы будут опубликованы в журнале, индексируемом Scopus.",
    "Принципы публикации материалов конференции.",
    "Сборник не разместят в РИНЦ.",
    "ICICSP 2018-2025年会议论文集都已Ei核心以及Scopus检索",
  ])
    assert.equal(facts(t).indexing, "", t);
  assert.match(
    facts("ICICSP 2018-2025年会议论文集都已Ei核心以及Scopus检索").indexHistory,
    /Scopus/,
  );
  const mixed = facts(
    "Опубликован сборник статей, индексируемый в РИНЦ, а лучшие доклады будут предложены в журнале Scopus.",
  );
  assert.match(mixed.indexing, /РИНЦ/);
  assert.doesNotMatch(mixed.indexing, /Scopus/);
  assert.match(
    facts("Conference proceedings will be submitted to Scopus").indexing,
    /Scopus · планируется/,
  );
});
test("publication tab and information letter contribute separate index claims", async () => {
  const result = await inspect(
    "https://example.org/cfp",
    new AbortController().signal,
    '<a href="/publication">Publication</a><a href="/info_letter.pdf">Скачать</a>',
    [],
    async (src) => ({
      src,
      mime: "text/plain",
      data: src.endsWith("pdf")
        ? "Сборник будет включён в РИНЦ."
        : "Proceedings will be submitted to Scopus.",
    }),
  );
  assert.match(result.indexing, /РИНЦ/);
  assert.match(result.indexing, /Scopus/);
  assert.equal(
    result.references.filter((x) => x.title.includes("индексация")).length,
    2,
  );
});
