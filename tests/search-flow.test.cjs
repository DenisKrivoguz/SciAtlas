const test = require("node:test");
const assert = require("node:assert/strict");
const search = require("../desktop/search.cjs");
const { expand, queries } = require("../desktop/discover.cjs");
const { inspect } = require("../desktop/facts.cjs");
const { profiles } = require("../desktop/profiles.cjs");
const venues = require("../desktop/venues.cjs");
const runtime = require("../desktop/runtime.cjs");
const { run } = require("../desktop/engine.cjs");
const { attach, candidates } = require("../android/compact.cjs");
const input = {
  group: "events",
  countries: ["RU"],
  topics: ["ГИС"],
  from: "2027-01-01",
  to: "2027-12-31",
};
const signal = () => new AbortController().signal;
test("Calendar reads beyond page three, including unrelated pages, and stops on a repeat", async () => {
  const found = [];
  let calls = 0;
  await search.calendarPages(
    search.msu,
    input,
    signal(),
    async (url) => {
      calls++;
      const n = Math.min(5, Number(new URL(url).searchParams.get("page") || 1));
      assert.ok(calls < 8);
      return (
        '<article class="event-card"><a class="event-card__link" href="/rus/event/' +
        n +
        '/">ГИС</a><p class="event-card__date">1 марта 2027</p><span itemprop="org">Вуз</span><span itemprop="addressCountry">' +
        (n < 4 ? "Казахстан" : "Россия") +
        "</span></article>"
      );
    },
    (r) => found.push(r.sourceUrl),
  );
  assert.equal(calls, 6);
  assert.deepEqual(
    found.map((r) => r.split("/").at(-2)),
    ["4", "5"],
  );
});
test("A late document and late topic are reachable, JSON-LD events do not need a model", async () => {
  const html =
    '<script type="application/ld+json">' +
    JSON.stringify({
      "@graph": [
        {
          "@type": "Event",
          name: "Конференция ГИС",
          location: {
            address: {
              addressCountry: { name: "Россия" },
              addressLocality: "Пермь",
            },
          },
          startDate: "2027-07-12T10:00:00+05:00",
        },
        {
          "@type": "Event",
          name: "Конференция ГИС",
          location: { address: { addressCountry: "KZ" } },
          startDate: "2027-08-01",
        },
      ],
    }) +
    "</script>";
  const list = Array.from({ length: 24 }, (_, i) => ({
    title: "Конференция " + i,
    url: "https://example.org/" + i,
  }));
  let found = [],
    seen = [];
  for await (const part of expand(
    list,
    signal(),
    { ...input, countryCode: "RU" },
    async (url, s) => {
      seen.push(url);
      if (url.endsWith("/1")) throw Error("offline");
      return inspect(
        url,
        s,
        url.endsWith("/23")
          ? html
          : "<p>Конференция по географии " +
              "Про программу. ".repeat(80) +
              "ГИС 12 июня 2027 года.</p>",
      );
    },
  )) {
    found.push(...part.structured);
    for (const p of part.pending)
      if (p.url !== "https://example.org/1")
        assert.match(p.summary.slice(0, 240), /ГИС/);
  }
  assert.equal(seen.length, 24);
  assert.equal(found.length, 1);
  assert.equal(found[0].city, "Пермь");
  assert.equal(found[0].start, "2027-07-12");
  assert.ok(
    queries(
      { code: "RU" },
      { ...input, topics: ["один", "два", "три", "четыре", "пять", "шесть"] },
    ).some((s) => s.includes("шесть") && s.includes("site:ru")),
  );
});
test("OpenReview selects the year, country and subject, never a submission date", async () => {
  const calls = [],
    rows = [];
  await venues.openReview(
    input,
    signal(),
    async (url) => {
      calls.push(url);
      if (calls.length === 1)
        return JSON.stringify({
          groups: [
            { members: ["Test/2027/Conference", "Test/2026/Conference"] },
          ],
        });
      assert.ok(!url.includes("2026"));
      return JSON.stringify({
        groups: [
          {
            id: "Test/2027/Conference",
            content: {
              title: { value: "Workshop on GIS" },
              location: { value: "Moscow, Russia" },
              start_date: { value: "Mar 17 2027" },
              date: { value: "Submission Start: Jan 20 2027" },
            },
          },
        ],
      });
    },
    (a) => rows.push(...a),
  );
  assert.equal(rows[0].start, "2027-03-17");
  assert.equal(rows[0].countryCode, "RU");
  assert.equal(rows[0].deadline, undefined);
});
test("University cards support month boundaries, Unicode dashes and repeated dates", () => {
  const html =
    '<a href="/gis" class="t-card__link">Конференция ГИС</a></div><div class="t-card__descr">28 сентября − 2 октября 2027</div>';
  const r = venues.university(html + html);
  assert.equal(r.length, 1);
  assert.equal(r[0].start, "2027-09-28");
  assert.equal(r[0].end, "2027-10-02");
  assert.ok(venues.relevant(r[0], input));
  assert.ok(!venues.relevant(r[0], { ...input, topics: ["Гидрология"] }));
});
test("After one Qwen failure later documents and countries still run, with only one model request at a time", async (t) => {
  let active = 0,
    peak = 0,
    calls = 0;
  const patch = (obj, values) => {
    const prev = { ...obj };
    Object.assign(obj, values);
    t.after(() => {
      for (const k of Object.keys(values)) delete obj[k];
      Object.assign(obj, prev);
    });
  };
  patch(runtime, {
    mobile: true,
    ready: () => true,
    stop: () => {},
    attach,
    candidates,
    local: async () => async (_, ctx) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setImmediate(resolve));
      active--;
      const title = ctx.batch[0].title;
      if (++calls === 1)
        throw Object.assign(Error("slow page"), { modelFailure: true });
      return JSON.stringify({
        items: [
          {
            title,
            start: "2027-05-01",
            evidence: title,
            countryCode: ctx.job.code,
            kind: "Конференция",
          },
        ],
      });
    },
  });
  patch(search, {
    supplements: async () => [],
    retrieve: async (j) =>
      Array.from({ length: 5 }, (_, i) => ({
        url: "https://example.org/" + i,
        title: "ГИС страны " + j.code + " " + i,
      })),
  });
  t.mock.method(require("../desktop/facts.cjs"), "enrich", async () => {});
  const result = await run(
    {
      mode: "search",
      settings: { engine: "qwen" },
      input: { ...input, countries: ["RU", "CN"] },
    },
    signal(),
    () => {},
  );
  assert.equal(peak, 1);
  assert.equal(calls, 10);
  assert.equal(result.items.length, 9);
  assert.equal(result.localProblem, "slow page");
});
test("Explicit cancellation stops pagination without losing emitted rows", async () => {
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(
    search.calendarPages(
      search.msu,
      input,
      controller.signal,
      async () => {
        calls++;
        controller.abort();
        controller.signal.throwIfAborted();
      },
      () => {},
    ),
    { name: "AbortError" },
  );
  assert.equal(calls, 1);
});
test("OpenAlex continues beyond 2000, detects a looping cursor and keeps partial results", async (t) => {
  let pages = 0;
  t.mock.method(global, "fetch", async (url) => {
    if (url.includes("/authors/")) return Response.json({ id: "A123" });
    const p = ++pages;
    assert.ok(p <= 21);
    return Response.json({
      results: Array.from({ length: 100 }, (_, i) => ({
        id: p + "-" + i,
        title: "Работа " + p + " " + i,
      })),
      meta: { count: 3000, next_cursor: String(Math.min(p, 20)) },
    });
  });
  const r = await profiles({ mode: "works", value: "A123" });
  assert.equal(r.papers.length, 2100);
  assert.equal(r.partial, true);
});
