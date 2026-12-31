const test = require("node:test");
const assert = require("node:assert/strict");
const { forVisitors } = require("../desktop/eventPurpose.cjs");
const { affinity } = require("../desktop/topicMatch.cjs");
const { rankedCalls } = require("../desktop/calls.cjs");
const { shortlist } = require("../src/advisor.ts");
test("Visitor events stay separate even on exact topic matches, until new publication evidence appears", () => {
  const forum = {
    group: "events",
    kind: "Форум",
    title: "Форум высоких технологий и цифровой инфраструктуры",
    theme: "Искусственный интеллект",
    deadline: "2027-01-01",
    dates: [{ label: "Регистрация" }],
  };
  assert.ok(forVisitors(forum));
  assert.ok(
    forVisitors({
      ...forum,
      title: "Конгресс молодых учёных",
      kind: "Конгресс",
    }),
  );
  assert.ok(
    !forVisitors({
      ...forum,
      proceedings: { kind: { value: "Сборник тезисов" } },
    }),
  );
  assert.ok(!forVisitors({ ...forum, dates: [{ label: "Полная статья" }] }));
  assert.ok(
    !forVisitors({
      ...forum,
      kind: "Симпозиум",
      title: "IX Симпозиум по географии",
      terms: "Тезисы будут опубликованы в сборнике",
    }),
  );
  assert.ok(
    forVisitors({
      ...forum,
      kind: "Конференция",
      title: "Digital Expo",
      terms: "Публикация не предусмотрена",
    }),
  );
  assert.ok(!forVisitors({ title: "Conference on GIS" }));
  assert.deepEqual(
    shortlist([forum], "Где опубликовать тезисы?", "2026-12-01", [], []),
    [],
  );
});
test("A computer vision title counts as AI, not remote sensing. Manual priorities still apply", () => {
  const entry = { title: "IEEE International Conference on Computer Vision" };
  const tags = ["Климатология", "ДЗЗ", "Искусственный интеллект"];
  assert.deepEqual(affinity(entry, tags), {
    tier: "matching",
    hits: ["Искусственный интеллект"],
  });
  assert.equal(affinity(entry, tags, ["Климатология"]).tier, "related");
  assert.equal(affinity(entry, ["ДЗЗ"]).tier, "other");
  assert.equal(
    affinity(
      { title: "Industry Forum", evidence: "Artificial Intelligence" },
      tags,
    ).tier,
    "related",
  );
});
test("Fast rank lookup observes geography, dates and explicit rank, also when the topic is not primary", async () => {
  const input = {
    rank: "top",
    countries: ["CN"],
    from: "2027-01-01",
    to: "2027-12-31",
    topics: ["ГИС"],
  };
  const read = async () =>
    JSON.stringify([
      {
        title: "TEST",
        description: "Computer Systems Conference",
        rank: { core: "A*", ccf: "B" },
        confs: [
          {
            date: "June 1-3, 2027",
            place: "Hong Kong, China",
            link: "https://example.org/2027",
          },
        ],
      },
    ]);
  assert.equal((await rankedCalls(input, read)).length, 1);
  for (const alters of [
    { countries: ["RU"] },
    { to: "2027-05-01" },
    { rank: "ccfA" },
    { rank: "A" },
    { q: "climate" },
  ])
    assert.equal((await rankedCalls({ ...input, ...alters }, read)).length, 0);
});
const { reconcileTrack, submissionDate } = require("../src/submission.ts");
const {
  sites,
  discover,
  exhibitions,
  fromSite,
  linkedEvents,
  satellites,
} = require("../desktop/visits.cjs");
const { visitKind } = require("../desktop/eventPurpose.cjs");
test("Main track does not reopen with a later workshop call", () => {
  const record = {
    abstractDue: "2027-03-17",
    paperDue: "2026-10-08",
    deadline: "2027-03-17",
    deadlineLabel: "Статья основного трека",
    dates: [
      { label: "Аннотация", date: "2026-10-01" },
      { label: "Аннотация", date: "2027-03-17" },
    ],
  };
  assert.equal(submissionDate(record), "2026-10-01");
  assert.equal(reconcileTrack(record).deadline, "2026-10-08");
  assert.equal(record.abstractDue, "2027-03-17");
  assert.equal(
    reconcileTrack({ ...record, dates: [] }).abstractDue,
    "2027-03-17",
  );
});
test("Visitor types keep companion events distinct and protect publication calls", () => {
  const [event] = satellites(
    "<li>Мероприятие-спутник КМУ г. Иркутск 4–5 октября 2027</li>",
  );
  assert.equal(event.city, "Иркутск");
  assert.equal(visitKind(event), "Спутник");
  assert.ok(forVisitors(event));
  assert.equal(
    visitKind({ title: "Мероприятие-спутник Конгресса молодых учёных" }),
    "Спутник",
  );
  assert.equal(visitKind({ title: "Форум «Экспо»" }), "Форум");
  assert.equal(visitKind({ title: "Экспозиция АПК" }), "Выставка");
  assert.equal(forVisitors({ ...event, abstractDue: "2027-06-02" }), false);
  assert.deepEqual(satellites("<li>Мероприятие-спутник КМУ, 2027</li>"), []);
});
const official =
  'Выставка AGRAVIA 20–22 января 2027 Москва <a href="/program">Программа</a>';
test("Official visitor pages require evidence of dates, city and links", () => {
  const [item] = fromSite(sites[0], official);
  assert.equal(item.end, "2027-01-22");
  assert.equal(item.references[0].url, "https://agravia.org/program");
  assert.equal(item.apply, "");
  assert.deepEqual(fromSite(sites[0], official.replace("Москва", "")), []);
  assert.deepEqual(
    fromSite(sites[0], official.replace("20–22 января", "")),
    [],
  );
});
test("Venue listings separate a two-month event from adjacent consumer fairs", () => {
  const full =
    '<div class="list-item"><span>Агро</span><em>Выставка агротехнологий</em><b>29 Января 2027 &mdash; 2 февраля 2027</b><strong>Сайт:</strong> <a href="https://fair.example/">Сайт</a></article>';
  const all = exhibitions(
    full + full.replace("Агро", "Досуг").replace("агротехнологий", "игрушек"),
    "https://www.crocus-expo.ru/exhibition/?year=2027",
  );
  assert.equal(all.length, 1);
  assert.equal(all[0].start, "2027-01-29");
  assert.equal(all[0].end, "2027-02-02");
});
test("Discovery streams independent results and respects language, country, dates, interruption", async () => {
  const input = {
    countries: ["RU"],
    from: "2027-01-01",
    to: "2027-12-31",
    type: "Выставка",
    q: "москва",
  };
  const adapter = {
    rss: async () => [],
    candidateURL: () => true,
    page: async (u) => (u === sites[0].source ? official : ""),
  };
  const calls = [];
  const search = (q, signal = new AbortController().signal) =>
    discover(q, signal, (b) => calls.push(...b), adapter);
  await search(input);
  await search({ ...input, type: "Форум" });
  await search({ ...input, q: "Беларусь" });
  await search({ ...input, from: "2028-01-01", to: "2028-12-31" });
  await search({ ...input, countries: ["BY"] });
  assert.equal(calls.length, 1);
  await assert.rejects(search(input, AbortSignal.abort()), {
    name: "AbortError",
  });
});
test("Structured international visitor event must match the country and be active", () => {
  const item = {
    "@type": "BusinessEvent",
    name: "科技论坛",
    startDate: "2027-02-10",
    location: { address: { addressLocality: "北京", addressCountry: "CN" } },
  };
  const page = (v) =>
    '<script type="application/ld+json">' + JSON.stringify(v) + "</script>";
  const url = "https://forum.example/";
  assert.equal(linkedEvents(page(item), url, "CN").length, 1);
  assert.equal(linkedEvents(page(item), url, "RU").length, 0);
  assert.equal(
    linkedEvents(page({ ...item, eventStatus: "EventCancelled" }), url, "CN")
      .length,
    0,
  );
  assert.equal(
    linkedEvents(page({ ...item, description: "Call for papers" }), url, "CN")
      .length,
    0,
  );
});
