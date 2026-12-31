// Look for explicit ways of attending. An online form or a video recording
// says nothing about whether an author can present remotely.
function attendance(text = "", label = false) {
  const s = String(text || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/он-лайн/g, "онлайн")
    .replace(/\s+/g, " ");
  const compact =
    (label && s.length < 90) ||
    /^(?:(?:очно|заочно|онлайн|гибридный|дистанционно|online|in.person|virtual|hybrid|и|или|and|or)[\s,./–-]*)+$/i.test(
      s,
    );
  const clean = s
    .replace(
      /без очного (?:участия|доклада|выступления)|(?:выступить|доклад\S*) (?:онлайн|дистанционно) (?:нельзя|невозможно)|(?:онлайн|дистанционн\S*)[ -]выступлени\S* не (?:допуска|предусмотр)\S*/g,
      " ",
    )
    .replace(
      /онлайн[- ](?:трансляци|регистраци|подач|оплат|заявк)[а-я]*|(?:online|virtual) (?:broadcast|streaming|registration|payment|submission|application|form)\b/g,
      " ",
    )
    .replace(
      /(?:заочн|дистанционн|онлайн|очн)[а-я]*[ -](?:участие|формат|форма|доклад)[^.;]{0,35}?не (?:предусмотр|допуск|провод|разреш)[а-я]*/g,
      " ",
    )
    .replace(
      /\b(?:remote|online|virtual|in.person) (?:participation|presentations?|attendance) (?:is )?(?:not |un)(?:allowed|available|permitted|supported|possible)/g,
      " ",
    )
    .replace(/(?:listener|co.author|attendee)s?\s*\(in.person only\)/g, " ")
    .replace(
      /(?:не предусмотрен[аоы]?|не допускается|нет|только без|невозможн[аоы]?)\s+(?:очно|заочно|онлайн|дистанционн)[а-я]*/g,
      "",
    )
    .replace(
      /(?:заочн|очн|дистанционн|онлайн)[а-я]*(?: участи[ея]| форм[аы]| формат)? (?:не (?:предусмотр|допуска|провод|возмож)|исключен|невозмож)[а-я]*/g,
      "",
    )
    .replace(
      /\bno (?:online|virtual|remote|hybrid|in.person) (?:participation|presentation|option)s?\b/g,
      "",
    );
  const hybrid =
    /очно[-– ]дистанционн|смешанн[а-я]* формат|гибридн(?:ый|ом|ая|ой|ое)[ -](?:форм|режим|участ)|\bhybrid (?:format|event|conference|mode|participation)\b|in.person (?:and|or) online|(?:^|[^а-я])(?:очно и онлайн|очное и дистанционное|очно и дистанционно)/i.test(
      clean,
    ) ||
    (compact && /гибрид|hybrid/.test(clean));
  const both =
    /(?:^|[^а-я])очно[-– ]заочн|(?:^|[^а-я])очно (?:и|или|\/) заочно|(?:^|[^а-я])очн(?:ой|ым|ых|ого|ое|ая).{0,30}заочн/.test(
      clean,
    );
  const format =
    /(?:форм(?:ат|а|ы)(?: проведения| участия| конференции| работы)?|участие|участвовать|проходит|проводится|проводиться|состоится|выступить|выступление|доклад)[ :–—-]+([^.;]{1,78})/g;
  const lists = Array.from(
    clean.matchAll(format),
    (m) => m[1].split(/(?:организац|регистрац|подач|заявк)/)[0],
  ).join(" ");
  const words = compact ? clean : lists;
  const inPerson =
    /face.to.face only|очны[ех] и заочны[ех] доклад/.test(clean) ||
    hybrid ||
    both ||
    /(?:^|[^а-я])очн(?:о|ое|ая|ой|ый|ом|ую)(?![а-я])|\bin.person\b/.test(
      words,
    ) ||
    /(?:^|[^а-я])(?:только очн|очн[а-я]+ (?:форм|участи|режим|присутств))|\bin.person (?:only|participation|presentation|conference)\b/.test(
      clean,
    );
  const online =
    /дистанционно в формате|дистанционного участия|выступить (?:онлайн|дистанционно)|доклады онлайн/.test(
      clean,
    ) ||
    hybrid ||
    /(?:^|[^а-я])(?:онлайн(?![ -](?:регистрац|заявк|оплат|подач))|дистанционн)|\b(?:online|virtual|remote)\b/.test(
      words,
    ) ||
    /(?:дистанционн[а-я]*|онлайн)[ -](?:форм|участи|режим|доклад|выступлен)|(?:участие|режиме) онлайн|\b(?:online|virtual|remote) (?:conference|participation|presentation|attendance|format)\b/.test(
      clean,
    );
  const absent =
    (both ||
      /заочн/.test(words) ||
      /заочн[а-я]* (?:форм|участи|публикац|доклад)|(?:публикац|размещени)[^.;]{0,65}без (?:устного )?(?:выступлен|доклад)|publication without (?:a )?presentation/i.test(
        clean,
      )) &&
    !/(?:выступление|доклад|представление доклада) обязател|обязательн[а-я]* (?:устн[а-я]* )?выступлен|только (?:при условии выступления|после выступления)|не (?:будут )?публикуются без|без (?:выступления|доклада) не|presentation (?:is )?(?:mandatory|required)|must (?:be )?present(?:ed)?\b|will not include papers that have not been presented/i.test(
      s,
    );
  return [inPerson && "Очно", online && "Онлайн", absent && "Заочно"]
    .filter(Boolean)
    .join(" и ")
    .replace(/ и (О|З)/g, (_, c) => " и " + c.toLowerCase());
}
function supports(value, mode) {
  return (
    !mode || attendance(value, true).toLowerCase().split(" и ").includes(mode)
  );
}
function display(value) {
  return attendance(value, true)
    .replace(/^Очно и онлайн/, "Гибридный")
    .replace("Гибридный и заочно", "Гибридный · заочно");
}
function ranked(x, rank) {
  return (
    !rank ||
    (rank === "top"
      ? ["A*", "A"].includes(x.coreRank) || x.ccfRank === "A"
      : rank === "ccfA"
        ? x.ccfRank === "A"
        : x.coreRank === rank)
  );
}
function expanded(x, input) {
  return !!(
    (input?.ieee &&
      (x.xploreStatus || x.ieeeRole || /\bIEEE\b/i.test(x.title))) ||
    (input?.rank && ranked(x, input.rank))
  );
}
module.exports = { expanded, attendance, display, supports, ranked };
