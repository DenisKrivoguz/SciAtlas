const { test } = require("node:test");
const assert = require("node:assert/strict");
const { facts, inspect, materials } = require("../desktop/facts.cjs");
const {
  publicationPrice,
  mergeProceedings,
} = require("../desktop/proceedings.cjs");
const { eventFees } = require("../desktop/eventFees.cjs");
const { merge } = require("../desktop/engine.cjs");

const letter =
  "Участие в конференции бесплатное. Будет издан сборник научных статей. Стоимость публикации материалов – 2 000 руб. + почтовые расходы на пересылку сборника. Примерный срок выхода сборника ноябрь 2027 г.";
const rows =
  "Организационные взносы\nдля очных участников: 2500 рублей\nдля заочных участников: 1500 рублей\nдля школьников: 1000 рублей (один на доклад). В организационный взнос входит подготовка электронной версии сборника. После рецензирования тезисы будут опубликованы в сборнике.";
test("Participation, proceedings, postage and approximate release have independent evidence", () => {
  const {
    fees,
    proceedings: p,
    indexing,
  } = facts(letter, "https://example.org/1.pdf");
  assert.equal(fees, "Бесплатно");
  assert.equal(p.kind.value, "Сборник статей");
  assert.match(publicationPrice(p), /2\s000 ₽/);
  assert.equal(p.shipping.value, "отдельно");
  assert.equal(p.release.value, "ноябрь 2027");
  assert.equal(p.price.url, "https://example.org/1.pdf");
  assert.match(p.price.quote, /публикации материалов/);
  assert.ok(!indexing);
});
test("A list under a common fee header retains each rate and distinguishes inclusion", () => {
  const { fees, proceedings: p } = facts(rows);
  assert.deepEqual(
    eventFees(fees).rows.map((r) => [r.label, r.price.replace(/\s/g, "")]),
    [
      ["Очно", "2500₽"],
      ["Заочно", "1500₽"],
      ["Школьники", "1000₽"],
    ],
  );
  assert.equal(p.kind.value, "Сборник тезисов");
  assert.equal(publicationPrice(p), "В оргвзносе");
});
test("No invented free publication or indexing from abstract acceptance or past proceedings", () => {
  for (const t of [
    "Приём тезисов открыт. Регистрация бесплатна.",
    "Публикация не включена в оргвзнос.",
    "Сборник статей не будет издан.",
    "В предыдущем году вышел сборник тезисов.",
    "Стоимость публикации в журнале — 4000 рублей.",
    "Registration fee does not include publication.",
  ])
    assert.equal(facts(t).proceedings, undefined, t);
});
test("Currency, rate units and free publications stay distinct from attendance", () => {
  const p = facts(
    "Publication fee: USD 50 per paper. Accepted papers will be published in the conference proceedings.",
  ).proceedings;
  assert.match(
    publicationPrice(p, { date: "2026-10-10", rates: { USD: 90 } }),
    /4\s500 ₽ за статью/,
  );
  assert.equal(p.kind.value, "Сборник материалов");
  const fee = facts("Стоимость публикации — 350 руб. за страницу.");
  assert.equal(fee.fees, "");
  assert.equal(publicationPrice(fee.proceedings), "350 ₽ за страницу");
  assert.equal(
    facts("Публикация тезисов бесплатна.").proceedings.price.value,
    "Бесплатно",
  );
});
test("An encoded attachment is discovered, followed and kept on a subsequent partial refresh", async () => {
  const source = "https://example.org/2027",
    url =
      "https://example.org/" +
      encodeURIComponent("Информационное письмо № 1.pdf");
  const html = '<a href="' + url + '">Скачать</a>';
  assert.equal(materials(html, source)[0].title, "Информационное письмо");
  const signal = new AbortController().signal;
  const data = await inspect(source, signal, html, [], async (src) => ({
    mime: "text/plain",
    src,
    data: letter,
  }));
  assert.equal(data.sourcesRead, 2);
  assert.equal(data.proceedings.price.url, url);
  const stale = await inspect(
    source,
    signal,
    null,
    [{ title: "Файл", url }],
    async () => {
      throw Error("offline");
    },
  );
  assert.equal(stale.sourcesRead, 0);
  assert.deepEqual(
    mergeProceedings(data.proceedings, stale.proceedings),
    data.proceedings,
  );
  const item = {
    title: "Конференция",
    start: "2027-01-01",
    source,
    proceedings: data.proceedings,
  };
  const list = [item];
  merge(list, [
    {
      ...item,
      proceedings: facts("Сборник материалов будет издан в мае 2027")
        .proceedings,
    },
  ]);
  assert.equal(list[0].proceedings.kind.value, "Сборник статей");
  assert.equal(list[0].proceedings.release.value, "май 2027");
  assert.equal(list[0].proceedings.price.url, url);
});
