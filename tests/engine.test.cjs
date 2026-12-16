const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, clean, url, run } = require("../desktop/engine.cjs");
const row = {
  title: "Пример",
  source: "https://example.org/c",
  start: "2027-02-28",
  evidence: "Программа",
};
test("only web links and cited entries", () => {
  assert.equal(url("file:///etc/hosts"), "");
  assert.equal(url("javascript:alert(0)"), "");
  assert.equal(
    clean({
      items: [row, { ...row, source: "invalid" }, { ...row, evidence: "" }],
    }).length,
    1,
  );
});
test("invalid dates, earlier end date and malformed mail ignored", () => {
  const [v] = clean({
    items: [
      {
        ...row,
        end: "2027-01-01",
        deadline: "2027-02-30",
        email: "a@b.c\nbcc:x",
      },
    ],
  });
  assert.equal(v.start, row.start);
  for (const i of [v.end, v.deadline, v.email]) assert.equal(i, "");
});
test("Qwen limited to retrieved sources", () => {
  assert.equal(clean({ items: [row] }, new Set()).length, 0);
  assert.equal(clean({ items: [row] }, new Set([row.source])).length, 1);
});
test("rejects invalid model answers", () => {
  assert.throws(() => parse("Ничего не найдено"));
  assert.deepEqual(parse('{"items":[]}'), { items: [] });
});
test("search cannot start without model", async () => {
  await assert.rejects(
    run({ input: {}, mode: "search", settings: {} }, null, () => {}),
    /помощника/,
  );
});
