const test = require("node:test");
const assert = require("node:assert/strict");
const { profiles, decodeHtml } = require("../desktop/profiles.cjs");
const {
  combine,
  rincId,
  rincRows,
  decodeFile,
} = require("../desktop/bibliography.cjs");
const {
  eligible,
  audienceOf,
  expandedTitle,
} = require("../desktop/audience.cjs");
const { shortlist, localAdvice } = require("../src/advisor.ts");
const { suggestTerms } = require("../src/disciplines.ts");
test("Publication matching keeps existing titles, source labels and distinct DOI", () => {
  const a = combine(
    ["Водные ресурсы"],
    [
      { title: "ВОДНЫЕ   РЕСУРСЫ.", source: "РИНЦ" },
      {
        title: "Водные ресурсы",
        source: "ORCID",
        doi: "https://doi.org/10.1234/AB",
      },
      { title: "Water", source: "OpenAlex", doi: "10.1234/ab" },
    ],
  );
  assert.equal(a.papers.length, 1);
  assert.deepEqual(a.paperMeta[a.papers[0]].sources, [
    "РИНЦ",
    "ORCID",
    "OpenAlex",
  ]);
  const b = combine(
    a.papers,
    [{ title: "Водные ресурсы", doi: "10.1234/xy" }],
    a.paperMeta,
  );
  assert.equal(b.papers.length, 2);
});
test("Saved eLibrary HTML extracts publication links without scripts or ads", () => {
  const html =
    '<script><a href="item.asp?id=333">bad title</a></script><a href="item.asp?id=123"><b>Почвы &amp; климат</b></a><a href="https://other.ru/item.asp?id=456">other</a>';
  assert.equal(rincRows(html, decodeHtml)[0].title, "Почвы & климат");
  assert.equal(rincRows(html, decodeHtml).length, 1);
  assert.equal(
    rincId("https://elibrary.ru/author_profile.asp?authorid=456"),
    "456",
  );
  assert.equal(rincId("https://elibrary.ru.evil.org/?authorid=456"), "");
  assert.equal(decodeFile(Buffer.from([207, 238, 247, 226, 224])), "Почва");
});
test("eLibrary follows same-author pages and explains restricted access", async (t) => {
  let n = 0;
  t.mock.method(global, "fetch", async (u) => {
    n++;
    if (n === 1)
      return new Response(
        '<a href="item.asp?id=1">Первая работа</a><a href="author_items.asp?authorid=42&amp;pagenum=2">2</a>',
      );
    if (n === 2) {
      assert.match(u, /authorid=42&pagenum=2/);
      return new Response('<a href="item.asp?id=2">Вторая работа</a>');
    }
    return new Response("", { status: 403 });
  });
  assert.equal(
    (await profiles({ mode: "rinc", value: "42" })).papers.length,
    2,
  );
  await assert.rejects(profiles({ mode: "rinc", value: "42" }), /Импортируйте/);
});
test("ORCID finds names during OpenAlex outage, explicit ORCID reads public links", async (t) => {
  t.mock.method(global, "fetch", async (u) => {
    if (u.includes("openalex")) throw Error("offline");
    if (u.includes("expanded-search"))
      return Response.json({
        "expanded-result": [
          {
            "orcid-id": "0000-0002-1825-0097",
            "given-names": "Anna",
            "family-names": "Lee",
          },
        ],
      });
    if (u.endsWith("/person"))
      return Response.json({
        "researcher-urls": {
          "researcher-url": [
            {
              url: {
                value: "https://elibrary.ru/author_profile.asp?authorid=33",
              },
            },
          ],
        },
        name: { "given-names": { value: "Anna" } },
      });
    return Response.json({ group: [] });
  });
  const [x] = await profiles({ mode: "find", value: "Ли Анна" });
  assert.equal(x.source, "ORCID");
  assert.equal(
    (await profiles({ mode: "orcidProfile", value: x.id })).linked.eLIBRARY,
    "33",
  );
});
test("Eligibility depends on audience rather than the social channel", () => {
  const x = { title: "II ВНТСК им. В.В. Найденко" };
  assert.match(expandedTitle(x.title), /студентов/);
  assert.equal(eligible(x, "Молодой учёный, Преподаватель"), false);
  assert.equal(eligible(x, "Учёный, Магистрант"), true);
  assert.ok(eligible(x, ""));
  assert.ok(
    eligible(
      {
        title: "Экология",
        host: "Студенческое научное общество",
        source: "https://vk.com/sno",
      },
      "Преподаватель",
    ),
  );
  assert.ok(
    eligible(
      {
        title: "Студенческая конференция",
        eligibility: "Студенты, преподаватели и учёные",
      },
      "Учёный",
    ),
  );
  assert.deepEqual(
    audienceOf({ eligibility: "Студенты, аспиранты и молодые учёные" }),
    ["Студенты", "Аспиранты", "Молодые учёные"],
  );
  assert.equal(
    eligible({ terms: "Только для студентов." }, "Преподаватель"),
    false,
  );
});
test("Urgent advice comes from relevant future events, excludes private data", () => {
  const entry = {
    group: "events",
    title: "Урбанистика",
    start: "2027-03-05",
    abstractDue: "2027-02-01",
    application: { notes: "private" },
    trip: { budget: "private" },
  };
  const q =
    "Мне срочно нужно выступить и опубликовать тезисы. Что посоветуешь?";
  const found = shortlist(
    [
      { ...entry, id: "old", abstractDue: "2026-01-01" },
      { ...entry, id: "student", eligibility: "Только студенты" },
      { ...entry, id: "removed", dismissed: true },
      { ...entry, id: "no", terms: "Тезисы не публикуются" },
      { ...entry, id: "a" },
      { ...entry, id: "b", terms: "Издаётся сборник тезисов" },
    ],
    q,
    "2026-12-23",
    "Преподаватель",
    ["Урбанистика"],
  );
  assert.deepEqual(
    found.map((x) => x.id),
    ["b", "a"],
  );
  assert.doesNotMatch(JSON.stringify(found), /private/);
  assert.match(localAdvice(found, q).answer, /01.02.2027/);
  assert.equal(localAdvice([], q).cards.length, 0);
});
test("Suggestions include terminology and synonyms and exclude selected tags", () => {
  assert.ok(suggestTerms("урб", []).includes("Урбанистика"));
  assert.ok(suggestTerms("дистанц", []).includes("ДЗЗ"));
  assert.ok(!suggestTerms("урб", ["Урбанистика"]).includes("Урбанистика"));
});
test("RINC reads the Android bridge target and rejects another author", async (t) => {
  let author = "17";
  t.mock.method(
    global,
    "fetch",
    async () =>
      new Response('<a href="item.asp?id=333">Моя публикация</a>', {
        headers: {
          "X-Source":
            "https://www.elibrary.ru/author_items.asp?authorid=" + author,
        },
      }),
  );
  assert.equal(
    (await profiles({ mode: "rinc", value: "17" })).papers.length,
    1,
  );
  author = "23";
  await assert.rejects(profiles({ mode: "rinc", value: "17" }), /Импортируйте/);
});
test("OpenAlex via ORCID only imports a unique exact author match", async (t) => {
  const x = {
    id: "https://openalex.org/A22",
    display_name: "Test",
    orcid: "https://orcid.org/0000-0002-1825-0097",
  };
  let duplicates = false;
  t.mock.method(global, "fetch", async (u) => {
    const url = new URL(u);
    if (url.pathname === "/authors")
      return Response.json({ results: duplicates ? [x, x] : [x] });
    if (url.pathname === "/authors/A22") return Response.json(x);
    return Response.json({
      results: [{ title: "Работа", doi: "10.1234/abc" }],
      meta: { count: 1 },
    });
  });
  const run = () =>
    profiles({ mode: "alexOrcid", value: "0000-0002-1825-0097" });
  assert.deepEqual((await run()).papers, ["Работа"]);
  duplicates = true;
  await assert.rejects(run(), /уточнить автора/);
});
