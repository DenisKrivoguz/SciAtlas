const test = require("node:test");
const assert = require("node:assert/strict");
const { migrate } = require("../android/migrate.cjs");
const { compact, attach } = require("../android/compact.cjs");
const storage = (rec) => ({ getItem: (key) => JSON.stringify(rec[key]) });
test("Android: clean install and migration of 0.6 workspace", () => {
  assert.equal(migrate(storage({})), null);
  const prev = {
    user: {
      name: "Автор",
      org: "Университет",
      topics: "ГИС, Климат",
      auto: false,
    },
    country: "AM",
    year: 2027,
    records: {
      r1: { group: "events", star: true, title: "Форум", draft: "Текст" },
      r2: { group: "funds", title: "Конкурс" },
    },
  };
  const db = migrate(storage(prev));
  assert.equal(db.entries.length, 2);
  assert.equal(db.criteria.events.from, "2027-01-01");
  assert.deepEqual(db.criteria.events.countries, ["AM"]);
  assert.equal(db.entries[0].application.body, "Текст");
  assert.equal(db.entries[0].star, true);
  assert.equal(db.entries[1].application, undefined);
  assert.deepEqual(db.tags.research, ["ГИС", "Климат"]);
  assert.equal(db.settings.updates, "off");
  assert.equal(db.settings.engine, "");
  assert.equal(db.orgs[0].name, "Университет");
});
test("Android: bounded local prompt across tasks, preserving user question", () => {
  const long = "Заголовок научной статьи ".repeat(500);
  const batch = [{ url: "https://example.org", summary: long }],
    job = { code: "RU" };
  for (const [mode, input] of Object.entries({
    search: { group: "events", from: "2027-01-01", to: "2027-12-31" },
    grant: {
      конкурс: "Конкурс",
      условия: long,
      работы: [{ n: 1, title: long }],
    },
    trip: { to: "Москва" },
    chat: { q: "Что известно?", history: [] },
    translate: { title: long },
    tags: [{ n: 1, title: long }],
  })) {
    const p = compact(long, { mode, input, batch, job });
    assert.ok(Buffer.byteLength(p) <= 1800);
    assert.match(p, /JSON/);
    if (mode === "chat") assert.ok(p.includes(input.q));
  }
  assert.throws(
    () => compact(long, { mode: "chat", input: { q: long, history: [] } }),
    /Сократите/,
  );
});
test("Android: source URLs come from retrieved documents and excerpts must match", () => {
  const page = {
    title: "Форум",
    summary: "Доклады до 10 марта",
    url: "https://example.org/forum",
  };
  const parsed = {
    items: [
      { source: "https://other.invalid", evidence: "Доклады до 10 марта" },
      { evidence: "До 12 марта" },
    ],
  };
  const result = attach(parsed, page).items;
  assert.equal(result.length, 1);
  assert.equal(result[0].source, page.url);
});
const { relevant } = require("../desktop/topicMatch.cjs");
const { candidates } = require("../android/compact.cjs");
const search = require("../desktop/search.cjs");
test("Personal topics filter old and incoming events independently of the venue", () => {
  const topics = ["ГИС", "ДЗЗ", "Урбанистика", "Гидрология"];
  for (const title of [
    "Экономика",
    "Личность, норма и патология",
    "Архитектура. Городской университет",
  ]) {
    const row = {
      title,
      host: "Институт гидрологии",
      countryCode: "RU",
      start: "2027-01-21",
    };
    assert.ok(!relevant(row, topics));
    assert.ok(
      !search.eligible(row, { code: "RU" }, { group: "events", topics }),
    );
    assert.ok(relevant(row, []));
  }
  assert.ok(
    relevant({ title: "Earth observation and remote sensing" }, topics),
  );
  assert.ok(relevant({ title: "Изучение водохранилищ" }, topics));
  assert.ok(!relevant({ title: "Логистика" }, ["ГИС"]));
});
test("Android limits duplicate and unrelated documents before inference", () => {
  const input = { group: "events", topics: ["ГИС"], q: "Карта" };
  const pages = ["Экономика", "ГИС", "ГИС", "Карта и ГИС", "ГИС", "ГИС"].map(
    (title, i) => ({ url: "https://example.org/" + i, title }),
  );
  const seen = new Set(),
    docs = candidates([...pages, pages[3]], input, seen);
  assert.equal(docs.length, 3);
  assert.equal(docs[0], pages[3]);
  assert.equal(candidates(pages, input, seen).length, 2);
  assert.equal(candidates(pages, input, seen).length, 0);
  assert.match(
    compact("x".repeat(2400), {
      mode: "search",
      input,
      job: { code: "RU" },
      batch: docs,
    }),
    /Карта, ГИС/,
  );
  const x = attach(
    {
      items: [
        {
          title: "Форум",
          theme: "ГИС",
          matchedTopics: ["ГИС"],
          evidence: "Экономика",
        },
      ],
    },
    pages[0],
  ).items[0];
  assert.ok(!relevant(x, input.topics));
});
test("Android preserves page one if the next Qwen request times out", async (t) => {
  const runtime = require("../desktop/runtime.cjs");
  const engine = require("../desktop/engine.cjs");
  let calls = 0;
  const input = {
    group: "events",
    topics: ["ГИС"],
    countries: ["RU"],
    from: "2027-01-01",
    to: "2027-12-31",
  };
  const pages = [1, 2].map((n) => ({
    title: "ГИС и картография " + n,
    url: "https://example.org/" + n,
  }));
  for (const [mod, stubs] of [
    [
      runtime,
      {
        mobile: true,
        ready: () => true,
        local: async () => async () => {
          if (calls++)
            throw Object.assign(Error("timeout"), { modelFailure: true });
          return JSON.stringify({
            items: [
              {
                title: pages[0].title,
                countryCode: "RU",
                start: "2027-06-02",
                evidence: pages[0].title,
              },
            ],
          });
        },
        candidates,
        attach,
        stop: () => {},
      },
    ],
    [
      search,
      {
        plan: () => [{ name: "Россия", code: "RU" }],
        supplements: async () => [],
        retrieve: async () => pages,
      },
    ],
  ]) {
    const previous = { ...mod };
    Object.assign(mod, stubs);
    t.after(() => {
      for (const k of Object.keys(stubs)) delete mod[k];
      Object.assign(mod, previous);
    });
  }
  const updates = [];
  const r = await engine.run(
    { mode: "search", input, settings: { engine: "qwen" } },
    new AbortController().signal,
    (m) => updates.push(m),
  );
  assert.equal(r.localProblem, "timeout");
  assert.equal(r.items[0].source, pages[0].url);
  const before = updates.findIndex((x) => x.items?.length);
  assert.ok(
    before >= 0 &&
      before <
        updates.findIndex((x) => String(x).includes("2/2 · example.org")),
  );
});
test("Trip planner reports unknown towns instead of pretending there are no tickets", async () => {
  await assert.rejects(
    require("../desktop/travel.cjs").find(
      { from: "Москва", to: "неизвестно", train: true },
      new AbortController().signal,
    ),
    /Город назначения/,
  );
});
