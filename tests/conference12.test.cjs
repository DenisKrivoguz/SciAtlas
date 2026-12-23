const test = require("node:test");
const assert = require("node:assert/strict");
const {
  attendance,
  supports,
  display,
  ranked,
} = require("../desktop/participation.cjs");
const { computer } = require("../desktop/calls.cjs");
const { parse, sectionPages, scan } = require("../desktop/ieee.cjs");
const { queries } = require("../desktop/discover.cjs");
const { facts } = require("../desktop/facts.cjs");
const input = {
  group: "events",
  countries: ["RU"],
  from: "2027-01-01",
  to: "2027-12-31",
  topics: ["Искусственный интеллект"],
};
test("Participation separates remote presentations, hybrid and correspondence", () => {
  for (const [text, expected] of [
    ["Очно-заочное участие", "Очно и заочно"],
    ["Форма участия: заочная.", "Заочно"],
    ["Онлайн-регистрация на конференцию открыта.", ""],
    [
      "Формы участия: очная, заочная и дистанционная.",
      "Очно и онлайн и заочно",
    ],
    ["Заочное участие на конференции не предусмотрено.", ""],
    ["В очном формате. Онлайн-участие не предусмотрено.", "Очно"],
    [
      "Conference mode: face-to-face only; remote participation not allowed!",
      "Очно",
    ],
    ["Участие заочно. Выступление обязательно для включения в сборник.", ""],
    ["Co-author or listener (in-person only)", ""],
    ["Online registration. Hybrid conference.", "Очно и онлайн"],
    ["Возможна публикация тезисов без выступления.", "Заочно"],
  ])
    assert.equal(facts(text).attendance, expected, text);
  assert.ok(supports("Гибридный формат", "онлайн"));
  assert.ok(supports("Очно и онлайн", "очно"));
  assert.equal(display("Очно и онлайн"), "Гибридный");
  assert.equal(supports("Заочно", "очно"), false);
  assert.equal(supports("Очно и онлайн", "заочно"), false);
  assert.equal(supports("", "онлайн"), false);
});
test("Country-specific IEEE searches include Russian sites and preserve ordinary queries", () => {
  const qs = queries({ code: "RU" }, input);
  assert.ok(qs.some((q) => q.includes("IEEE Xplore") && q.includes("site:ru")));
  assert.ok(
    qs.some(
      (q) => q.includes("IEEE") && q.includes("Russia") && q.includes("2027"),
    ),
  );
  assert.ok(qs.some((q) => q.includes("ras.ru")));
  assert.ok(
    queries({ code: "KZ" }, { ...input, ieee: true }).some(
      (q) => q.includes("IEEE") && q.includes("Kazakhstan"),
    ),
  );
});
test("Official editions must contain a conference date, location and IEEE evidence", () => {
  const u = "https://neuront.etu.ru/2027/en/";
  const body =
    "VIII International Conference on Neural Networks and Neurotechnologies (NeuroNT'2027) June 3-4, 2027 Russia, Saint-Petersburg. Conference proceedings will be submitted for inclusion into IEEE Xplore.";
  const one = parse(u, body, input);
  assert.equal(one.start, "2027-06-03");
  assert.equal(one.end, "2027-06-04");
  assert.deepEqual(one.matchedTopics, input.topics);
  assert.equal(one.xploreStatus, "планируется подача");
  assert.ok(!one.indexing);
  assert.ok(!parse(u, body.replace("IEEE Xplore", "our journal"), input));
  assert.ok(!parse(u, body.replace("June 3-4, 2027", "June 3-4, 2026"), input));
  assert.ok(!parse(u, body, { ...input, countries: ["AM"] }));
  assert.ok(!parse(u, body, { ...input, q: "ocean" }));
});
test("Only subdomains of the section are followed, an offline directory cannot lose the other sites", async () => {
  assert.deepEqual(
    sectionPages(
      '<a href="https://csgb.ieeesiberia.org/">x</a><a href="https://edm.ieeesiberia.org.invalid/">x</a>',
    ),
    ["https://csgb.ieeesiberia.org/"],
  );
  const events = [];
  await scan(
    input,
    new AbortController().signal,
    async (u) => {
      if (!u.includes("edm.")) throw Error();
      return "July 1-5, 2027 IEEE EDM 2027 IEEE 28th International Conference of Young Professionals in Electron Devices and Materials (EDM) Altai Republic, Russia. AI Research.";
    },
    (r) => events.push(...r),
    [],
  );
  assert.equal(events.length, 1);
  assert.equal(events[0].start, "2027-07-01");
});
test("CORE and CCF are distinct. Explicit rank can retrieve outside the profile for All, never outside the region", () => {
  const s = {
    description: "Annual Conference on Machines",
    title: "ACM",
    rank: { core: "A*", ccf: "B" },
    confs: [
      {
        date: "June 12-15, 2027",
        place: "Moscow, Russia (hybrid)",
        link: "https://example.org/meeting",
      },
    ],
  };
  const json = JSON.stringify([s]);
  assert.equal(computer(json, input).length, 0);
  const result = computer(json, { ...input, rank: "top" });
  assert.equal(result.length, 1);
  assert.equal(result[0].attendance, "Очно и онлайн");
  assert.ok(ranked(result[0], "A*"));
  assert.ok(!ranked(result[0], "ccfA"));
  assert.ok(!ranked(result[0], "A"));
  assert.equal(
    computer(json, { ...input, countries: ["CN"], rank: "top" }).length,
    0,
  );
  assert.ok(!ranked({ coreRank: "B", ccfRank: "B" }, "top"));
});
