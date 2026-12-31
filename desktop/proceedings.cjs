// Only explicit statements about this edition. Publication charges never enter
// the registration tariff or establish an indexing claim.
const { amount, currency, eventFees } = require("./eventFees.cjs");
const money = String.raw`(?:${amount}\s*${currency}(?!\p{L})|${currency}\s*${amount}(?!\d))`;
const pricePattern = new RegExp(
  "(?:стоимость (?:публикации|опубликования|издания)|плата за публикацию|публикационный взнос|публикация|publication (?:fees?|charges?|cost)|article processing charge)" +
    "(?: (?:одной |одного |научной )?(?:статьи|тезисов|доклада|материалов|страницы|сборника|в сборнике)){0,2}" +
    "\\s*(?:составля[ею]т|в размере|is|of)?\\s*[:–—=-]?\\s*(?<price>" +
    money +
    "|бесплатн[ао]|free of charge|free)\\.?(?<unit>\\s*(?:за (?:одну )?(?:страницу|статью|доклад)|per (?:page|paper)))?",
  "iu",
);
const edition =
  /(?:примерный |планируемый |ориентировочный )?(?:срок )?(?:выход[а]? (?:в свет )?сборника|издания сборника|сборник (?:материалов )?(?:выйдет|будет (?:опубликован|издан)))(?: планируется)?(?: на| в)?\s*[:—–-]?\s*((?:январ[ье]|феврал[ье]|март[еа]?|апрел[ье]|ма[йе]|июн[ье]|июл[ье]|август[еа]?|сентябр[ье]|октябр[ье]|ноябр[ье]|декабр[ье]|[1-4IV]+ квартал[еа]?) 20\d{2})/iu;
const exclude =
  /прошл(?:ы|о)|предыдущ|ранее|архив|past editions?|previous|last year|(?:не |без )(?:буд[еу]т |предусмотрен[ао]? |планируется )?(?:опублик|издан|публикац|издава|выпуск)|не предусмотрен|не планируется|will not|not included|no proceedings/i;
function proceedings(raw, url = "") {
  const s = raw
    .normalize("NFKC")
    .replace(/\u00ad/g, "")
    .replace(/(\p{L})-\s+(?=\p{Ll})/gu, "$1")
    .replace(/\s+/g, " ");
  const result = {};
  const fact = (value, quote) => ({
    value,
    quote: quote.trim().slice(0, 320),
    url,
  });
  for (const sentence of s.split(/(?<!руб)(?<!рубл)(?<!г)[.!?;。]\s+/iu)) {
    if (exclude.test(sentence)) continue;
    const title = sentence.match(
      /сборник(?:а|е)? (?:научных )?статей|сборник(?:а|е)? (?:материалов и )?тезисов|(?:тезис[а-яё]*.{0,115}(?:в (?:электронной версии )?сборник|включены в сборник))|(?:book of abstracts|abstract book)|(?:материалы|доклады|статьи|тезисы|труды)[^.!?]{0,80}(?:издан|опубликован|выпущен|включен)[^.!?]{0,65}сборник|(?:издани[ея]|публикаци[яи]|выпуск|подготовка (?:электронной версии )?)\s*сборника|сборник.{0,48}будет (?:издан|опубликован|выпущен)|(?:издан|опубликован|выпущен)[а-я]* сборник|(?:published|included|appear) in (?:the )?(?:conference )?proceedings/iu,
    );
    if (
      title &&
      !/лучшие |отобранные |избранные |selected papers/i.test(sentence)
    ) {
      const type = /тезис|abstract/i.test(title[0])
        ? "Сборник тезисов"
        : /стат[ье]/i.test(sentence)
          ? "Сборник статей"
          : "Сборник материалов";
      if (!result.kind || result.kind.value === "Сборник материалов")
        result.kind = fact(type, sentence);
    }
    const charge = pricePattern.exec(sentence);
    if (
      charge &&
      !/в журнал|journal|дополнительн|сверх лимита/i.test(sentence)
    ) {
      let { price, unit } = charge.groups;
      if (/бесплатн|free/i.test(price)) price = "Бесплатно";
      if (/страницы/i.test(charge[0])) unit = " за страницу";
      result.price = fact(
        price,
        sentence.slice(Math.max(0, charge.index - 30)),
      );
      if (unit)
        result.price.unit = unit
          .trim()
          .replace(/per page/i, "за страницу")
          .replace(/per paper/i, "за статью");
    }
    if (
      !/не включ|не вход|не предусмотрен|не покрыва|not include/i.test(
        sentence,
      ) &&
      /(?:публикация|издание сборника|подготовка электронной версии сборника).{0,80}включен[аоы]? в (?:орг|регистрационн)|(?:орг(?:анизационный)?|регистрационный) взнос.{0,88}(?:включает|вход[ия]т).{0,85}(?:публикаци|издание сборника|подготовк[ау] электронной версии сборника)|registration fee includes (?:the )?(?:paper )?publication/i.test(
        sentence,
      )
    )
      result.included = fact("В оргвзносе", sentence);
    const postage = sentence.match(
      /(?:\+|плюс|дополнительно)\s*(?:почтовые расходы|пересылка сборника|доставка сборника)|(?:почтовые расходы|пересылка сборника|доставка сборника)(?: оплачива[ею]тся)? отдельно/i,
    );
    if (postage && /сборник|публикац/i.test(sentence)) {
      const value = sentence
        .slice(postage.index + postage[0].length)
        .match(new RegExp("^\\s*[:–—-]?\\s*(" + money + ")", "iu"))?.[1];
      result.shipping = fact(value || "отдельно", sentence);
    }
    const date = edition.exec(sentence);
    if (date)
      result.release = fact(
        date[1]
          .replace(
            /^(январ|феврал|апрел|июн|июл|сентябр|октябр|ноябр|декабр)е /i,
            "$1ь ",
          )
          .replace(/^(март|август|квартал)[ае] /i, "$1 ")
          .replace(/^мае /i, "май "),
        date[0],
      );
  }
  if (result.release && !result.kind)
    result.kind = fact("Сборник материалов", result.release.quote);
  if (result.price) delete result.included;
  return result;
}
function mergeProceedings(previous, next) {
  const result = { ...previous, ...next };
  if (next?.kind?.value === "Сборник материалов" && previous?.kind)
    result.kind = previous.kind;
  if (next?.price) delete result.included;
  else if (next?.included) delete result.price;
  return Object.keys(result).length ? result : undefined;
}
function publicationPrice(p, fx, country) {
  if (!p?.price) return p?.included?.value || "";
  return [
    eventFees(p.price.value, fx, country).brief || p.price.value,
    p.price.unit,
  ]
    .filter(Boolean)
    .join(" ");
}
function tariffs(text) {
  const labels = [];
  const section =
    /(?:организационн(?:ый взнос|ые взносы)|орг\.?\s*взнос[ы]?|стоимость участия|регистрационные взносы)\s*:?\s*(?=(?:для )?(?:очн|заочн|онлайн|студент|аспирант|школьник|слушател|докладчик|дистанционн))/giu;
  const row = new RegExp(
    "(?:для )?(очных|заочных|очное|заочное|онлайн|дистанционн(?:ых|ое)|студентов|аспирантов|школьников|слушателей|докладчиков)(?:[- ](?:участников|участие))?\\s*[:–—-]\\s*(" +
      money +
      "|бесплатно)",
    "giu",
  );
  for (const m of text.matchAll(section)) {
    const part = text
      .slice(m.index + m[0].length, m.index + m[0].length + 480)
      .split(/(?<!руб)[.!?]\s+|в организационный взнос/iu)[0];
    for (const [, name, price] of part.matchAll(row)) {
      const label = /^заоч/i.test(name)
        ? "Заочно"
        : /^оч/i.test(name)
          ? "Очно"
          : /дистанц|онлайн/i.test(name)
            ? "Онлайн"
            : {
                студентов: "Студенты",
                аспирантов: "Аспиранты",
                школьников: "Школьники",
                слушателей: "Слушатели",
                докладчиков: "Докладчики",
              }[name.toLowerCase()];
      labels.push(label + " · " + price);
    }
  }
  return [...new Set(labels)];
}
module.exports = { proceedings, mergeProceedings, publicationPrice, tariffs };
