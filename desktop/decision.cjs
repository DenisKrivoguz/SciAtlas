const { supports, attendance } = require("./participation.cjs");
const { parseFees, feeMode } = require("./eventFees.cjs");
const { forVisitors } = require("./eventPurpose.cjs");
const fields = [
  "modeQuote",
  "attendance",
  "submission",
  "terms",
  "requirements",
  "evidence",
];
const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/ё/g, "е");
const signals = (x) =>
  fields
    .map((k) => x[k])
    .filter(Boolean)
    .join(". ");
function authorModes(x) {
  const text = norm(signals(x));
  const value = [x.attendance, attendance(text)].filter(Boolean).join(" и ");
  const mustSpeak =
    /выступлени[ея] обязател|обязательн\S* (?:устн\S+ )?(?:доклад|выступлен)|presentation (?:is )?(?:mandatory|required)|must (?:be )?present(?:ed)?\b|no[- ]show policy.{0,60}(?:not|exclude)/i.test(
      text,
    );
  const onlineOnlyAudience =
    /(?:онлайн|дистанционн\S*)[^.;]{0,40}только (?:для )?слушател|онлайн[- ]трансляци|online (?:audience|viewing) only|только очн\S* (?:доклад|выступлен)|доклад\S* (?:только |исключительно )очно/.test(
      text,
    );
  const remoteTalk =
    /(онлайн|дистанционн\S*)[- ](?:с )?(?:доклад|выступлен|презентац)|(?:выступ\S*|доклад\S*) (?:в режиме )?(?:онлайн|дистанционн)|(?:virtual|remote|online) (?:talk|presentation)|present (?:online|remotely)/.test(
      text,
    );
  const noRemote =
    /(?:выступить|доклад\S*) (?:онлайн|дистанционно) (?:нельзя|невозможно)|онлайн[- ]участие не предусмотр|онлайн[- ](?:доклад\S*|выступлен\S*) не (?:допуска|предусмотр)|(?:выступ\S*|доклад\S*) (?:только|исключительно) очно|(?:in.person|onsite) presentations? only|no (?:virtual|online) presentations?/.test(
      text,
    );
  const absent =
    !mustSpeak &&
    !/без (?:выступления|доклада) не|не (?:допускается|предусмотрено) заочное|заочн\S* (?:участие|формат) не (?:допуска|предусмотр)/.test(
      text,
    ) &&
    (supports(value, "заочно") ||
      (/(?:публикац|издание|принимаются тезисы|тезисы)[^.;]{0,52}без (?:устного )?(?:выступлен|доклада)|publication without (?:a )?presentation/.test(
        text,
      ) &&
        !/без (?:выступления|доклада) не|не (?:публикуются|принимаются)/.test(
          text,
        )));
  return [
    supports(value, "очно") && "очно",
    !noRemote &&
      (remoteTalk || (!onlineOnlyAudience && supports(value, "онлайн"))) &&
      "онлайн",
    absent && "заочно",
  ].filter(Boolean);
}
function tariff(x, mode, fx) {
  const lines = (x.fees || "")
    .split(/[;\n]+/)
    .filter(
      (s) =>
        !/(?:слушател|attendee|listener|excursion|банкет|экскурс|публикац|страниц|студент|аспирант|member|член\S* ieee|student|co.author)/i.test(
          s,
        ),
    );
  const matches = lines.filter(
    (s) => mode && (supports(s, mode) || feeMode(s).toLowerCase() === mode),
  );
  const candidates = matches.length
    ? matches
    : lines.filter(
        (s) =>
          !/(?:очно|очн[ыо]|онлайн|заочн|дистанц|online|remote|on.site|virtual|in.person)/i.test(
            s,
          ),
      );
  const rub = (values) => {
    if (!values.length) return;
    const amounts = values.map(({ amount, code }) =>
      amount === 0 || code === "RUB"
        ? amount
        : fx?.rates?.[code] > 0
          ? Math.round(fx.rates[code] * amount)
          : undefined,
    );
    if (new Set(amounts).size === 1) return amounts[0];
  };
  const fee = rub(candidates.flatMap((s) => parseFees(s, x.countryCode)));
  const p = x.proceedings;
  const publication =
    p?.included || p?.price?.value === "Бесплатно"
      ? 0
      : p?.price &&
          !/страниц|page/i.test(
            [p.price.value, p.price.unit, p.price.quote].join(" "),
          )
        ? rub(parseFees(p.price.value, x.countryCode))
        : undefined;
  return { fee, publication };
}
function request(q) {
  const s = norm(q);
  const countries = {
    RU: /в россии|по россии|российск|россия|(?:^|\s)рф(?:$|\s)/,
    CN: /кита[еяй]|китайск/,
    KZ: /казахстан/,
    BY: /беларус/,
    AM: /армени/,
    IN: /инди[ия]/,
    VN: /вьетнам/,
    TH: /таиланд/,
    UZ: /узбекистан/,
  };
  const modes = [
    /заочн|без (?:устного )?(?:выступлен|доклад)/.test(s) && "заочно",
    /онлайн|дистанционн|удаленн/.test(s) && "онлайн",
    /(?:^|[^а-я])очн[оыае]/.test(s) && "очно",
  ].filter(Boolean);
  if (!modes.length && /без поездки|не выезжая/.test(s))
    modes.push("онлайн", "заочно");
  return {
    modes,
    countries: Object.keys(countries).filter((k) => countries[k].test(s)),
    free: /бесплат|без (?:орг)?взнос|без оплаты/.test(s),
    base: [
      /ринц/.test(s) && /ринц|rsci/i,
      /scopus|скопус/.test(s) && /scopus/i,
      /web of science|\bwos\b/.test(s) && /web of science|\bwos\b/i,
    ].filter(Boolean),
    kmu: /кму|конгресс[а]? молодых уч[её]ных/.test(s),
    visits:
      /кму|форум|спутник|выставк|знакомств|экспо|нетворк|конгресс/.test(s) &&
      !/тезис|публикац|стать[юия]/.test(s),
  };
}
function fits(x, intent) {
  if (
    intent.visits !== forVisitors(x) ||
    (intent.countries.length && !intent.countries.includes(x.countryCode))
  )
    return false;
  if (
    intent.kmu &&
    !/кму|конгресс[а]? молодых уч[её]ных/i.test(
      [x.title, x.theme, x.evidence].join(" "),
    )
  )
    return false;
  const modes = authorModes(x);
  if (intent.modes.length && !intent.modes.some((m) => modes.includes(m)))
    return false;
  if (
    intent.base.length &&
    !intent.base.some((re) =>
      (x.indexing || "")
        .split(/[;\n]/)
        .some(
          (s) =>
            re.test(s) &&
            !/не подтвержд|планиру|заявк|прошл|не индекс|будут направлен|submitted for|pending/i.test(
              s,
            ),
        ),
    )
  )
    return false;
  if (
    intent.free &&
    !(intent.modes.length ? intent.modes : [""]).some((m) => {
      const t = tariff(x, m);
      return (
        (!m || modes.includes(m)) &&
        t.fee === 0 &&
        (intent.visits || t.publication === 0)
      );
    })
  )
    return false;
  return true;
}
module.exports = { authorModes, tariff, request, fits };
function verification(x) {
  const rows = [];
  const add = (label, text) => {
    if (text) rows.push({ label, text: String(text).slice(0, 240) });
  };
  add("Организатор в объявлении", x.host);
  add("Формат в источнике", x.modeQuote);
  const parts = signals(x)
    .split(/[.;\n]/)
    .map((s) => s.trim());
  const quote = (re) =>
    parts.find(
      (s) =>
        re.test(s) &&
        !/(?:^|\s)(?:не|нет|без|no|not|without|планируется)\s/i.test(s),
    );
  add(
    "В программе",
    quote(
      /научн\S* комитет|программн\S* комитет|scientific committee|program committee/i,
    ),
  );
  add("О рецензировании", quote(/рецензир|peer.review/i));
  add("Участие IEEE", x.ieeeRole);
  add("Объявленная индексация", x.indexing);
  if (x.coreRank || x.ccfRank)
    add(
      "CCF DDL",
      [x.coreRank && "CORE " + x.coreRank, x.ccfRank && "CCF " + x.ccfRank]
        .filter(Boolean)
        .join(" · "),
    );
  if (supports(x.attendance, "заочно") && !authorModes(x).includes("заочно"))
    add(
      "Расхождение",
      "Указано заочное участие, но условия ограничивают публикацию без выступления.",
    );
  if (supports(x.attendance, "онлайн") && !authorModes(x).includes("онлайн"))
    add("Онлайн", "Возможность выступить удалённо требует уточнения.");
  return rows;
}
module.exports.verification = verification;
