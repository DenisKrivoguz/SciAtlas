const test = require("node:test");
const assert = require("node:assert/strict");
const { completed, refine, topicQueries } = require("../desktop/webstream.cjs");
const { scan } = require("../desktop/directory.cjs");
const { schedule, grounded } = require("../desktop/dates.cjs");
const { sections, vietnamese } = require("../desktop/notices.cjs");
const { inspect, facts } = require("../desktop/facts.cjs");
const { compact, attach } = require("../android/compact.cjs");
const input = {
  group: "events",
  from: "2027-01-01",
  to: "2027-12-31",
  countries: ["RU"],
  topics: ["Гидрология"],
};
const signal = new AbortController().signal;
test("a slow search provider cannot block an earlier response", async () => {
  let release;
  const first = new Promise((resolve) => (release = resolve));
  const reader = completed(
    [
      () => first,
      async () => ["early"],
      async () => {
        throw Error();
      },
    ],
    signal,
    2,
  );
  try {
    assert.deepEqual((await reader.next()).value.rows, ["early"]);
  } finally {
    release(["late"]);
  }
  const rest = [];
  for await (const r of reader) rest.push(r);
  assert.ok(rest.some((r) => r.failed));
  assert.ok(rest.some((r) => r.rows.includes("late")));
});
test("reject query operators and private fields in the follow-up search", async () => {
  const q = await refine(
    { ...input, profile: "PRIVATE" },
    { code: "VN" },
    async (p) => {
      assert.ok(!p.includes("PRIVATE"));
      return JSON.stringify({
        terms: [
          "Hydrology",
          "http://x.test",
          "hydrology",
          "NOT excluded",
          "site:ru",
          "GIS",
        ],
      });
    },
    signal,
  );
  assert.equal(q.length, 2);
  assert.match(q[0], /^Vietnam hydrology 2027 /);
  assert.match(q[1], /geographic information systems/);
  assert.ok(
    topicQueries(input, { code: "RU" }, ["general"]).some((t) =>
      t.includes("информационное письмо"),
    ),
  );
});
test("split university page by heading and do not mix terms of different calls", async () => {
  const base = "https://school.example.org/";
  const html =
    '<h2><a href="/a.pdf">Конференция по гидрологии</a></h2><a href="https://other.example.org/b.pdf">Письмо</a><h2>Симпозиум по робототехнике</h2><a href="https://www.school.example.org/c.pdf">Информационное письмо</a>';
  const rows = sections(html, base);
  assert.deepEqual(
    rows.map((x) => new URL(x.url).pathname),
    ["/a.pdf", "/c.pdf"],
  );
  const r = await inspect(base, signal, html, [], async () =>
    assert.fail("adjacent PDFs must be inspected separately"),
  );
  assert.deepEqual(r.sections, rows);
});
test("dates exclude publication days, deadlines and invalid days", () => {
  const a = schedule(
    "发布日期：2026年11月01日。会议时间：2027年03月08日至10日",
  );
  assert.deepEqual(
    a.map((s) => [s.start, s.end]),
    [["2027-03-08", "2027-03-10"]],
  );
  assert.equal(schedule("Deadline 12 May 2027; 30 февраля 2027").length, 0);
  const b = schedule("Конференция пройдёт с 30 июня по 3 июля 2027 года.");
  assert.deepEqual([b[0].start, b[0].end], ["2027-06-30", "2027-07-03"]);
});
test("Vietnamese call keeps abstract deadline separate", () => {
  const r = vietnamese(
    "Hội nghị về GIS",
    "Thời gian: 12/11/2027. Địa điểm: Đại học Hà Nội. Hạn nộp tóm tắt: 12/09/2027.",
    "https://school.example.org/",
  );
  assert.deepEqual(
    [r.start, r.abstractDue, r.city],
    ["2027-11-12", "2027-09-12", "Ханой"],
  );
});
test("mobile event date and title come from the same source, not filter bounds", () => {
  const title = "Конференция по гидрологии";
  const summary = "Конференция пройдёт 10–12 апреля 2027 в Москве.";
  const page = {
    title,
    summary,
    url: "https://school.example.org/",
    slots: schedule(summary),
  };
  const prompt = compact("", {
    mode: "search",
    input,
    job: { code: "RU" },
    batch: [page],
  });
  assert.ok(
    !prompt.includes(input.from) &&
      !prompt.includes(input.to) &&
      prompt.includes(input.topics[0]),
  );
  const row = { title, start: "2027-04-10" };
  const result = attach(
    {
      items: [
        row,
        { ...row, start: input.from },
        { ...row, title: "Выдуманная конференция" },
      ],
    },
    page,
  );
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].end, "2027-04-12");
  assert.deepEqual(
    grounded([{ ...row, source: page.url, start: input.from }], [page]),
    [],
  );
});
test("separate attendance tariffs and metadata-only publication", () => {
  const f = facts(
    "Организационный взнос составляет 3000 руб. очное участие, 1000 руб. дистанционное участие, 500 руб. заочное участие.",
  );
  assert.equal(f.fees.split("\n").length, 3);
  assert.match(f.fees, /Заочное участие · 500 ₽/);
  assert.equal(
    facts("Сборник РИНЦ, постатейное размещение не предусмотрено.").indexing,
    "",
  );
});
test("annual directory follows pagination and checks the detail against the theme", async () => {
  const titles = [
    "Международная конференция по праву",
    "Международная конференция по гидрологии",
  ];
  const calls = [],
    out = [];
  await scan(
    input,
    signal,
    async (u) => {
      calls.push(u);
      const id = Number(u.slice(-1));
      const t = titles[id - 1];
      if (u.includes("/info/")) return '<h1 class="inside_h1a">' + t + "</h1>";
      return (
        '<div class="index_cat_txt">5 мая 2027 <a href="/info/' +
        id +
        '">' +
        t +
        '</a><span id="short-organizers-1">Тестовый университет</span><p class="ross_p"><b>Россия, Москва</b></p></div>' +
        (id === 1 ? '<a href="/year/2027/2">2</a>' : "")
      );
    },
    (rows) => out.push(...rows),
  );
  assert.equal(calls.length, 4);
  assert.deepEqual(
    out.map((r) => r.title),
    [titles[1]],
  );
});
