// Extract dates before inference. The period selected in the UI is never
// evidence of an event. Keep submission dates separate from meeting dates.
const ru =
  "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split(
    " ",
  );
const en = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const month =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|" +
  ru.join("|") +
  ")";
const range = "(\\d{1,2})(?:\\s*[-–—]\\s*(\\d{1,2}))?";
const formats = [
  [
    new RegExp(
      "(?<!\\d)" + range + "\\s+(" + month + ")[, ]+?(20\\d\\d)",
      "ig",
    ),
    ([, a, b, m, y]) => [a, b, m, y],
  ],
  [
    new RegExp("\\b(" + month + ")\\s+" + range + "[, ]+?(20\\d\\d)", "ig"),
    ([, m, a, b, y]) => [a, b, m, y],
  ],
  [
    /(?:^|[^\d])(\d{1,2})[./](\d{1,2})[./](20\d\d)(?!\d)/g,
    ([, a, m, y]) => [a, null, m, y],
  ],
  [
    /(20\d\d)\s*[-年]\s*(\d\d?)\s*[-月]\s*(\d\d?)(?:\s*日?\s*[-–—至]\s*(\d\d?)\s*日)?(?!\d)/g,
    ([, y, m, a, b]) => [a, b, m, y],
  ],
];
function iso(year, month, day) {
  const s = [
    year,
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
  return Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().startsWith(s)
    ? s
    : "";
}
function schedule(text) {
  const slots = new Map();
  for (const m of text.matchAll(
    /(\d{1,2})\s+([а-яё]{3,8})\.?\s+(?:по|[-–—])\s+(\d{1,2})\s+([а-яё]{3,8})\.?\s+(20\d\d)/giu,
  )) {
    const mon = (t) => ru.findIndex((v) => v.startsWith(t.toLowerCase())) + 1;
    const start = iso(m[5], mon(m[2]), m[1]),
      end = iso(m[5], mon(m[4]), m[3]);
    const before = text.slice(Math.max(0, m.index - 55), m.index);
    if (
      !start ||
      end < start ||
      /при[её]м заяв|подач[аи]|регистраци|срок заявок/iu.test(before)
    )
      continue;
    const score = /состоится|пройд[её]т|проводится|проведения/iu.test(before)
      ? 14
      : 5;
    if (!slots.has(start) || slots.get(start).score < score)
      slots.set(start, {
        start,
        end,
        score,
        quote:
          before +
          m[0] +
          text.slice(m.index + m[0].length, m.index + m[0].length + 65),
      });
  }
  for (const [re, parse] of formats)
    for (const match of text.matchAll(re)) {
      const [a, b, m, y] = parse(match),
        name = m.toLowerCase();
      const number =
        Number(m) ||
        1 + Math.max(ru.indexOf(name), en.indexOf(name.slice(0, 3)));
      const start = iso(y, number, a),
        end = b ? iso(y, number, b) : "";
      if (!start || (b && end < start)) continue;
      const before = text
        .slice(Math.max(0, match.index - 82), match.index)
        .split(/[;。!?\n]|[.]\s+(?=[А-ЯA-Z])/u)
        .pop();
      const after = text.slice(
        match.index + match[0].length,
        match.index + match[0].length + 82,
      );
      const c = text.slice(
        Math.max(0, match.index - before.length),
        match.index + match[0].length + 82,
      );
      const due =
        /до\s*$|не позднее|дедлайн|срок (?:при[её]ма|подачи|заявок)|deadline|submit by|registration closes|submission date|hạn (?:nhận|nộp)|截止/iu.test(
          before,
        ) ||
        /^\s*(?:г\.?\s*)?[-:–—]\s*(?:оплата|при[её]м|подача|регистрация|deadline|submission)/iu.test(
          after,
        );
      if (
        due ||
        /发布(?:日期|时间)[：:]\s*$|приказ|опубликовано|posted on|updated on|published on|copyright|[№§]\s*$/iu.test(
          before,
        )
      )
        continue;
      const score =
        (end ? 4 : 0) +
        (/состоится|пройд[её]т|проходить|проведения|conference dates|held |thời gian|会议时间|举办时间|论坛时间|拟于|定于|大会时间/i.test(
          before,
        )
          ? 8
          : 0) +
        (/конференц|симпозиум|conference|hội nghị|семинар|workshop|会议/iu.test(
          c,
        )
          ? 2
          : 0);
      if (!slots.has(start) || slots.get(start).score < score)
        slots.set(start, { start, end, score, quote: c.trim() });
    }
  return [...slots.values()].sort((a, b) => b.score - a.score);
}
function grounded(items, batch) {
  return items.flatMap((row) => {
    const page = batch.find((p) => p.url === row.source);
    if (!page?.slots) return [row];
    const slot = page.slots.find((s) => s.start === row.start);
    if (!slot) return [];
    const end = slot.end || "";
    return [{ ...row, end }];
  });
}
module.exports = { schedule, grounded };
