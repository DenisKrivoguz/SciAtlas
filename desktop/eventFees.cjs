// The source wording is always preserved. Only presentation uses converted prices.
const aliases = {
  RUB: "₽|руб(?:лей|ля|ль)?",
  USD: "US\\$|\\$|доллар(?:ов|а)?(?: США)?",
  EUR: "€|евро",
  CNY: "RMB|CN¥|人民币|元|юан(?:ь|ей|я)",
  VND: "₫|đồng|донг(?:ов|а)?",
  KRW: "₩|вон(?:а|ы)?",
  JPY: "иен(?:а|ы)?|йен(?:а|ы)?",
  KZT: "₸|тенге",
  AMD: "֏|драм(?:ов|а)?",
  THB: "฿|бат(?:ов|а)?",
  INR: "₹|рупи(?:я|й|и)",
  UZS: "сум(?:ов|а)?",
  KGS: "сом(?:ов|а)?",
  BYN: "бел\\.?\\s*руб(?:лей|ля)?",
  TRY: "₺",
  GBP: "£",
  AZN: "₼",
  IDR: "Rp\\.",
  GEL: "₾",
  AED: "",
  SGD: "S\\$",
  HKD: "HK\\$",
  TJS: "сомони",
  TMT: "",
  MYR: "",
  BRL: "R\\$",
  CHF: "",
  CAD: "CA\\$",
  AUD: "AU\\$",
  ZAR: "",
  RSD: "",
  PLN: "",
  SAR: "",
  EGP: "",
  HUF: "",
  CZK: "",
  TWD: "NT\\$",
};
const rules = Object.entries(aliases).map(([code, pattern]) => [
  code,
  new RegExp("^(?:" + code + (pattern ? "|" + pattern : "") + ")$", "iu"),
]);
const currency =
  "(?:" +
  Object.keys(aliases).join("|") +
  "|" +
  Object.values(aliases).filter(Boolean).join("|") +
  "|¥|￥)";
const amount =
  "(?:\\d{1,3}(?:[., \\u00a0\\u202f]\\d{3})+(?!\\d)|\\d+)(?:[.,]\\d{1,2})?";
const pair = "(" + amount + ")(?:\\s*[-–—]\\s*(" + amount + "))?";
const expression = new RegExp(
  "(?<![\\p{L}\\d])(" +
    currency +
    ")\\s*" +
    pair +
    "(?![\\d]|[.,]\\d)|(?<![\\d.,])" +
    pair +
    "\\s*(" +
    currency +
    ")(?!\\p{L})|(?<!\\p{L})(?:бесплатно|без взноса|free of charge|free)(?!\\p{L})",
  "giu",
);
function parseFees(text, country) {
  const out = [];
  for (const m of text.matchAll(expression)) {
    const sign = m[1] || m[6];
    if (!sign) {
      out.push({ amount: 0, code: "RUB" });
      continue;
    }
    const code = /^[¥￥]$/.test(sign)
      ? { CN: "CNY", JP: "JPY" }[country]
      : rules.find(([, r]) => r.test(sign))?.[0];
    if (!code) continue;
    for (const digits of [m[2] || m[4], m[3] || m[5]].filter(Boolean)) {
      const value = Number(
        digits.replace(/\s|[.,](?=\d{3}(?!\d))/gu, "").replace(",", "."),
      );
      if (Number.isFinite(value)) out.push({ amount: value, code });
    }
  }
  return out;
}
function feeMode(line) {
  const modes = [
    /(?:^|[^а-я])очн[а-я]*|\bin.person\b/i.test(line) && "Очно",
    /заочн/i.test(line) && "Заочно",
    /онлайн|дистанционн|\bonline\b/i.test(line) && "Онлайн",
  ].filter(Boolean);
  return modes.length === 1 ? modes[0] : "";
}
function role(line) {
  const text = line.split(/\s+[·—]\s+|:\s+/)[0].replace(/^для /i, "");
  if (
    /дополнительн.{0,14}страниц|превышение объ[её]ма|extra page|additional page|экскурси|банкет|проживание|дополнительн.{0,10}стать/i.test(
      text,
    )
  )
    return "";
  if (/^участники конференции$/i.test(text)) return "Участие";
  if (/^аспиранты$/i.test(text)) return "Аспиранты";
  if (/таможенн/i.test(text)) return "РФ и ТС";
  if (/граждан россии/i.test(text)) return "РФ";
  if (/студент|аспирант|student/i.test(text)) return "Студенты";
  if (/слушател|без публикаци|без статьи|listener|non.author/i.test(text))
    return "Слушатели";
  if (/без членств|non.member/i.test(text)) return "Без членства";
  if (/член[ыа]? |комитет|member/i.test(text)) return "Члены";
  if (feeMode(text)) return feeMode(text);
  if (/автор|стать[ия]|докладчик|author/i.test(text)) return "Авторы";
  if (/групп/i.test(text)) return "Группы";
  return text !== line && text.length < 22 && !parseFees(text).length
    ? text
    : "Участие";
}
const numeric = new Intl.NumberFormat("ru-RU", {
  useGrouping: "always",
  maximumFractionDigits: 2,
});
const precise = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 8 });
function eventFees(raw = "", fx, country) {
  const groups = new Map(),
    codes = new Set();
  for (const line of (raw || "").split(/\n|;\s*/)) {
    const label = role(line.trim());
    if (!label) continue;
    for (const { amount, code } of parseFees(line, country)) {
      const rate = fx?.rates?.[code];
      const converted =
        amount > 0 && code !== "RUB" && rate > 0 && Number.isFinite(rate);
      if (converted) codes.add(code);
      const rub = converted || code === "RUB" || !amount;
      const value = converted ? Math.round(rate * amount) : amount;
      const text = !amount
        ? "Бесплатно"
        : (converted ? "≈ " : "") +
          (converted && !value ? "< 1" : numeric.format(value)) +
          " " +
          (rub ? "₽" : code);
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push({
        text,
        value,
        rub,
        code,
        from: /(?:^|\s)(?:от|from)\s*\d/iu.test(line),
      });
    }
  }
  const rows = [];
  for (const [label, options] of groups) {
    // Never compare amounts in two different currencies without a rate.
    const priced = options.filter((p) => p.rub);
    const choices = priced.length
      ? priced
      : options.filter((p) => p.code === options[0].code);
    const min = choices.reduce((a, b) => (a.value <= b.value ? a : b));
    const range = min.from || choices.some((p) => p.value !== min.value);
    rows.push({
      label,
      price:
        range && min.value > 0 ? "от " + min.text.replace(/^≈ /, "") : min.text,
    });
  }
  const priority = (label) =>
    ["РФ", "РФ и ТС"].includes(label)
      ? -1
      : ["Авторы", "Участие", "Без членства"].includes(label)
        ? 0
        : ["Члены", "Группы", "Слушатели", "Студенты"].includes(label)
          ? 2
          : 1;
  rows.sort((a, b) => priority(a.label) - priority(b.label));
  const rates = [...codes].map(
    (code) => "1 " + code + " = " + precise.format(fx.rates[code]) + " ₽",
  );
  const hint = [
    rates.length
      ? "ЦБ РФ · " +
        fx.date.split("-").reverse().join(".") +
        "\n" +
        rates.join("\n")
      : "",
    raw,
  ]
    .filter(Boolean)
    .join("\n\n");
  const first = rows[0];
  return {
    rows,
    brief: first
      ? (feeMode(first.label) ? first.label + " · " : "") + first.price
      : "",
    hint,
  };
}
module.exports = { eventFees, parseFees, amount, currency, feeMode };
