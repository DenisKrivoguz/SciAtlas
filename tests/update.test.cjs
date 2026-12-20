const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  crypto = require("node:crypto");
const { download } = require("../desktop/runtime.cjs");
const { profiles } = require("../desktop/profiles.cjs");
const { plan, eligible, direct, msu, rnf } = require("../desktop/search.cjs");
const { run } = require("../desktop/engine.cjs");
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sci-test-download-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return {
    dir,
    signal: new AbortController().signal,
    a: {
      url: "https://example.org/model",
      file: "test",
      size: 6,
      sha: crypto.createHash("sha256").update("abcdef").digest("hex"),
    },
  };
}
test("interrupted download resumes from last byte and verifies hash", async (t) => {
  const { dir, signal, a } = fixture(t),
    progress = [];
  await assert.rejects(
    download(
      a,
      dir,
      signal,
      () => {},
      async () => new Response("abc"),
    ),
    /прервана/,
  );
  const p = await download(
    a,
    dir,
    signal,
    (n) => progress.push(n),
    async (u, opts) => {
      assert.equal(opts.headers.Range, "bytes=3-");
      return new Response("def", {
        status: 206,
        headers: { "content-range": "bytes 3-5/6" },
      });
    },
  );
  assert.equal(fs.readFileSync(p, "utf8"), "abcdef");
  assert.equal(progress.at(-1), 100);
});
test("checksum mismatch discards corrupt model", async (t) => {
  const { dir, signal, a } = fixture(t);
  await assert.rejects(
    download(
      a,
      dir,
      signal,
      () => {},
      async () => new Response("abcdeg"),
    ),
    /сумма/,
  );
  assert.deepEqual(fs.readdirSync(dir), []);
});
test("server without Range restarts safely", async (t) => {
  const { dir, signal, a } = fixture(t);
  fs.writeFileSync(path.join(dir, "test.part"), "xxx");
  const f = await download(
    a,
    dir,
    signal,
    () => {},
    async () => new Response("abcdef"),
  );
  assert.equal(fs.readFileSync(f, "utf8"), "abcdef");
});
test("missing Qwen is actionable and does not send anything", async () => {
  await assert.rejects(
    run(
      { settings: { engine: "qwen" }, input: {}, mode: "search" },
      new AbortController().signal,
      () => {},
    ),
    /Скачайте Qwen/,
  );
});
test("Russian funding sources first, extra countries and explicit student selection", () => {
  const jobs = plan({
    group: "funds",
    countries: ["VN", "CN", "RU"],
    audience: "Учёный",
  });
  assert.deepEqual(
    jobs.map((x) => x.code),
    [...Array(6).fill("RU"), "CN", "VN"],
  );
  for (const fund of [
    "РНФ",
    "ФСИ",
    "Минобрнауки",
    "Президентские гранты",
    "Другие фонды",
    "Региональные программы",
  ])
    assert.ok(jobs.some((j) => j.name === fund));
  assert.equal(
    plan({ group: "funds", type: "Студенческие конкурсы" })[0].name,
    "Студенческие программы",
  );
  assert.equal(plan({ group: "funds", audience: "Бакалавр" }).length, 7);
});
test("dates, country, audience and funding deadline enforced", () => {
  const row = {
    title: "Программа",
    start: "2027-01-05",
    deadline: "2026-12-25",
    countryCode: "RU",
  };
  const input = { group: "events", from: "2027-01-01", to: "2027-12-31" };
  const job = plan(input)[0];
  assert.ok(eligible(row, job, input));
  assert.ok(!eligible({ ...row, title: "Конкурс для школьников" }, job, input));
  assert.ok(!eligible({ ...row, countryCode: "DE" }, job, input));
  assert.ok(!eligible(row, job, { ...input, group: "funds" }));
  assert.ok(
    eligible(row, job, { ...input, group: "funds", from: "2026-12-20" }),
  );
});
test("official directory links preserved, off-host links ignored", () => {
  const html =
    '<article class="event-card"><a class="event-card__link" href="/rus/event/1/">Наука</a></h2>17 Мая 2027</article>';
  assert.equal(
    direct(msu, html)[0].url,
    "https://lomonosov-msu.ru/rus/event/1/",
  );
  assert.equal(
    direct(msu, html.replace("/rus", "https://other.invalid/rus")).length,
    0,
  );
  const body =
    '<div class="contest-name">Имя</div><div class="contest-name">Конкурс</div>до 29.01.2027<div class="contest-status"><a href="/upload/doc.pdf"></a>';
  assert.equal(direct(rnf, body)[0].url, "https://rscf.ru/upload/doc.pdf");
});
test("author lookup, metrics and paged publications use selected author ID", async (t) => {
  const x = {
    id: "https://openalex.org/A567",
    display_name: "Test",
    summary_stats: { h_index: 5 },
    counts_by_year: [{ year: 2025, cited_by_count: 9 }],
  };
  t.mock.method(global, "fetch", async (url) => {
    const u = new URL(url);
    if (u.pathname === "/authors") return Response.json({ results: [x] });
    if (u.pathname === "/authors/A567") return Response.json(x);
    assert.equal(u.searchParams.get("filter"), "author.id:A567");
    return Response.json({
      meta: {
        count: 101,
        next_cursor: u.searchParams.get("cursor") === "*" ? "next" : null,
      },
      results: Array.from(
        { length: u.searchParams.get("cursor") === "*" ? 100 : 1 },
        (_, n) => ({ id: u.searchParams.get("cursor") + n, title: "Работа" }),
      ),
    });
  });
  const [a] = await profiles({ mode: "find", value: "Test" });
  const data = await profiles({ mode: "works", value: a.id });
  assert.equal(data.papers.length, 101);
  assert.equal(data.stats.h, 5);
  assert.equal(data.stats.years[0].citations, 9);
});
test("Scholar metrics separately from publications, access restrictions respected", async (t) => {
  t.mock.method(
    global,
    "fetch",
    async (url) =>
      new Response(
        url.includes("blocked")
          ? "captcha"
          : '<table id="gsc_rsb_st"><tr><td>Citations</td><td>12</td></tr><tr><td>h-index</td><td>2</td></tr><tr><td>i10-index</td><td>1</td></tr></table><a class="gsc_a_at">Title</a>',
      ),
  );
  const r = await profiles({ mode: "scholar", value: "testID" });
  assert.equal(r.stats.h, 2);
  assert.deepEqual(r.papers, ["Title"]);
  await assert.rejects(
    profiles({ mode: "scholar", value: "blocked" }),
    /ограничил/,
  );
});
const { adapt } = require("../desktop/adapter.cjs");
const { merge, clean } = require("../desktop/engine.cjs");
const {
  faculty,
  calendarCards,
  conferencePage,
} = require("../desktop/search.cjs");
const eventQuery = {
  group: "events",
  from: "2027-01-01",
  to: "2027-12-31",
  countries: ["RU"],
  topics: ["Почвоведение"],
};
test("search partitions cover every day including the last day and leap years", () => {
  for (const year of [2027, 2028]) {
    const from = year + "-01-01",
      to = year + "-12-31";
    const windows = plan({ ...eventQuery, from, to });
    assert.equal(windows.length, 4);
    assert.equal(windows[0].from, from);
    assert.equal(windows.at(-1).to, to);
    windows
      .slice(1)
      .forEach((w, i) =>
        assert.equal(Date.parse(w.from) - Date.parse(windows[i].to), 86400000),
      );
  }
});
test("future conference with past application and a school track remains visible", () => {
  const html =
    '<h2 itemprop="name"><a href="/nauka/123">Чтения о почвах</a></h2>Конференция состоится 1-4 марта 2027 года в г. Санкт-Петербург. Школьная секция. Можно подать заявку до 15 ноября 2026 г.';
  const [r] = faculty(html, eventQuery);
  assert.equal(r.deadline, "2026-11-15");
  assert.equal(r.end, "2027-03-04");
  assert.equal(
    faculty(html, { ...eventQuery, topics: ["Астрономия"] }).length,
    0,
  );
});
test("catalog import preserves fees, deadlines, topics and reference links without source prose", () => {
  const e = {
    title: "Научные чтения",
    kind: "Конференция",
    organizer: "Вуз",
    countryCode: "RU",
    start: "2027-03-01",
    sourceUrl: "https://example.org/page",
    evidence: "Секция почвоведения",
    fees: [{ category: "Слушатели", amount: "Бесплатно" }],
    deadlines: [{ stage: "paper", date: "2027-01-01" }],
    indexing: [
      { name: "РИНЦ", url: "https://example.org/venue", status: "announced" },
    ],
    informationLetterUrl: "javascript:alert(1)",
  };
  const [r] = clean({
    items: adapt(
      {
        events: [
          e,
          {
            ...e,
            eligibility: "Только школьники",
            title: "Иная",
            sourceUrl: "https://example.org/2",
          },
        ],
      },
      eventQuery,
      { code: "RU" },
    ),
  });
  assert.equal(r.paperDue, "2027-01-01");
  assert.match(r.fees, /Слушатели/);
  assert.equal(r.theme, "Почвоведение");
  assert.match(r.indexing, /заявлено/);
  assert.equal(r.references.length, 1);
});
test("duplicate conference titles merge without losing other editions or grant programs", () => {
  const items = [],
    entry = {
      title: "ХХХ Докучаевские молодежные чтения",
      countryCode: "RU",
      start: "2027-03-01",
      source: "https://example.org/a",
      languages: "русский",
    };
  merge(items, [
    entry,
    {
      ...entry,
      title:
        "Международная научная конференция ХХХ Докучаевские молодёжные чтения «Почвы»",
      source: "https://example.org/b",
      languages: "",
      fees: "0 ₽",
    },
    { ...entry, start: "2027-11-02" },
  ]);
  assert.equal(items.length, 2);
  assert.equal(items[0].languages, "русский");
  assert.equal(items[0].references.length, 1);
});
test("program documents are extracted from original grant format", () => {
  const [r] = clean({
    items: adapt(
      {
        calls: [
          {
            title: "Конкурс",
            agency: "РНФ",
            sourceUrl: "https://rscf.ru/contests/test",
            documentsUrl: "https://example.org/doc",
            documentAnalysis: {
              requirements: ["Аспиранты"],
              submissionSteps: ["Заполнить форму"],
            },
          },
        ],
      },
      { group: "funds" },
      { code: "RU" },
    ),
  });
  assert.equal(r.requirements, "Аспиранты");
  assert.equal(r.agency, "rscf");
  assert.equal(r.references[0].title, "Документация");
});
test("photo preview uses public addresses only and resolves relative metadata", () => {
  const { publicAddress, previewUrl } = require("../desktop/photo.cjs");
  assert.equal(
    previewUrl(
      '<meta content="/1.jpg" property="og:image">',
      "https://example.org/a",
    ),
    "https://example.org/1.jpg",
  );
  for (const ip of [
    "127.0.0.1",
    "169.254.169.254",
    "10.1.1.1",
    "192.168.10.1",
    "::1",
    "100.65.0.1",
  ])
    assert.equal(publicAddress(ip), false);
  assert.ok(publicAddress("8.8.8.8"));
});
