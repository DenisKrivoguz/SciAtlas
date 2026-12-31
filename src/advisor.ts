import decision from "../desktop/decision.cjs";
import { eligible, audienceOf } from "../desktop/audience.cjs";
import matchTopics from "../desktop/topicMatch.cjs";
const { affinity } = matchTopics;
import { submissionDate } from "./submission.ts";
import { displayTitle } from "./eventText.ts";

// Only fields from the announcement. No private forms, contacts, trips or notes.
export function shortlist(rows, q, today, roles, tags) {
  const intent = decision.request(q);
  const abstract = /тезис|аннотац|abstract/i.test(q);
  const wantsPaper = /стать[яиую]|full paper/i.test(q);
  const talk = /выступ|доклад|тезис|опублик|пода[тьч]|участв/i.test(q);
  const explicit = tags.filter((t) =>
    q.toLowerCase().includes(t.toLowerCase()),
  );
  const terms =
    q
      .toLowerCase()
      .match(/[\p{L}\d-]{4,}/gu)
      ?.filter(
        (s) =>
          !/(опублик|тезис|доклад|конферен|скор|сроч|каки|подай|научн|пода|успе|хоч|выступ|посовет|мероприят|участ|материал|наш[ае]|стат[ье]|помог|рекоменд)/.test(
            s,
          ),
      ) || [];
  return rows
    .flatMap((x) => {
      if (
        x.dismissed ||
        x.group !== "events" ||
        !decision.fits(x, intent) ||
        !eligible(x, roles) ||
        !x.title ||
        (x.end || x.start || "9999") < today ||
        /при[её]м закрыт|submission[s]? closed|отменен/i.test(x.status || "")
      )
        return [];
      const title = displayTitle(x),
        body = [
          x.kind,
          x.proceedings?.kind?.value,
          x.submission,
          x.terms,
          x.requirements,
          x.indexing,
          x.evidence,
          x.deadlineLabel,
          ...(x.dates || []).map((d) => d.label),
        ]
          .filter(Boolean)
          .join(" ");
      const due = intent.visits
        ? x.deadline || ""
        : abstract
          ? x.abstractDue || submissionDate(x)
          : wantsPaper
            ? x.paperDue || submissionDate(x)
            : submissionDate(x);
      if (due && due < today) return [];
      if (intent.visits)
        return [
          {
            id: x.id,
            title,
            city: x.city,
            start: x.start,
            due,
            score:
              (x.star ? 2 : 0) +
              terms.filter((t) =>
                [x.title, x.theme, x.city].join(" ").toLowerCase().includes(t),
              ).length *
                5,
            visit: true,
          },
        ];
      if (
        talk &&
        due &&
        due !== x.abstractDue &&
        due !== x.paperDue &&
        /регистрац|слушател|registration/i.test(x.deadlineLabel || "") &&
        due === x.deadline
      )
        return [];
      const kind = abstract
        ? /тезис|аннотац|abstract/i
        : wantsPaper
          ? /стат[ье]|full paper/i
          : /доклад|тезис|oral presentation|abstract/i;
      const evidence = body
        .split(/[\n.;!?]+/)
        .find(
          (s) =>
            kind.test(s) &&
            !/не (?:предусмотр|принима|публику|указ)|no abstracts/i.test(s),
        )
        ?.trim()
        .slice(0, 125);
      if (
        abstract &&
        /тезис[а-яё]* (?:не публику|не принима)|без публикации тезис|no abstracts/i.test(
          body,
        )
      )
        return [];
      const publication =
        /(?:сборник[а-яё]* (?:материал[а-яё]* и )?тезис|публикац[а-яё]* тезис|тезис[а-яё]*.{0,30}(?:опублик|сборник)|abstract book|book of abstracts)/i.test(
          body,
        ) && !/без публикац|публикац.{0,25}не предусмотр/i.test(body);
      const exact = !!(
        evidence ||
        (abstract
          ? x.abstractDue
          : wantsPaper
            ? x.paperDue
            : x.abstractDue || x.paperDue)
      );
      const { tier, hits } = affinity(x, explicit.length ? explicit : tags);
      if (explicit.length && !hits.length) return [];
      const match = [title, x.city, x.theme, x.titleEn].join(" ").toLowerCase();
      const named = terms.filter((s) => match.includes(s)).length;
      const score =
        (due ? 12 : 0) +
        (exact ? 14 : 0) +
        (publication && abstract ? 12 : 0) +
        (wantsPaper && x.proceedings?.kind?.value === "Сборник статей"
          ? 12
          : 0) +
        (tier === "matching" ? 6 : tier === "related" ? 2 : 0) +
        Math.min(named, 3) * 10 +
        (x.star ? 1 : 0);
      return [
        {
          id: x.id,
          title: title.slice(0, 170),
          city: x.city,
          start: x.start,
          due,
          topics: hits.slice(0, 3),
          audience: audienceOf(x),
          publication,
          proceedings: x.proceedings?.kind?.value,
          publishingFee:
            x.proceedings?.price?.value || x.proceedings?.included?.value,
          evidence,
          exact,
          score,
        },
      ];
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.due || "9999").localeCompare(b.due || "9999") ||
        (a.start || "").localeCompare(b.start || ""),
    )
    .slice(0, 5);
}
export function localAdvice(list, q) {
  if (decision.request(q).visits)
    return {
      answer: list.length
        ? "Ближайшие мероприятия для посещения"
        : "В базе пока нет подходящих мероприятий для посещения.",
      cards: list.slice(0, 3).map((x) => x.id),
    };
  const confirmed = list.filter((x) => x.exact && x.due);
  if (!list.length)
    return {
      answer:
        "В базе нет конференций с подтверждением всех запрошенных условий.",
      cards: [],
    };
  const picks = (confirmed.length ? confirmed : list).slice(0, 3);
  return {
    answer: confirmed.length
      ? "Начните с «" +
        picks[0].title +
        "». Срок подачи до " +
        picks[0].due.split("-").reverse().join(".") +
        ". " +
        (picks[0].proceedings && !/тезис/i.test(q)
          ? [picks[0].proceedings, picks[0].publishingFee]
              .filter(Boolean)
              .join(" · ")
          : /тезис|публи/i.test(q)
            ? picks[0].publication
              ? "В объявлении упоминается публикация тезисов. Проверьте требования к докладу и оформлению."
              : "Публикацию тезисов в сборнике нужно уточнить у организаторов."
            : "Сверьте требования к докладу.")
      : "В базе нет точного совпадения с известным сроком подачи. В этих объявлениях стоит уточнить условия.",
    cards: picks.map((x) => x.id),
  };
}
