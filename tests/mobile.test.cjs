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
