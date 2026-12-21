// Registration for listeners, payment and notification dates are not paper deadlines.
export function submissionDate(x) {
  const valid = (s) =>
    typeof s === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
  const dates = Array.isArray(x.dates)
    ? x.dates.filter((d) => valid(d?.date))
    : [];
  const first = (re) =>
    dates
      .filter(
        (d) =>
          re.test(d.label) &&
          !/оплат|решен|уведом|итог|acceptance|notification|payment|результат|принятия/i.test(
            d.label,
          ),
      )
      .map((d) => d.date)
      .sort()[0];
  const due =
    valid(x.deadline) &&
    !/оплат|уведом|итог|слушател|payment|notification|early bird|ранн/i.test(
      x.deadlineLabel || "",
    )
      ? x.deadline
      : "";
  return (
    (valid(x.abstractDue) && x.abstractDue) ||
    first(/тезис|аннотац|abstract/i) ||
    first(
      /подач[аи] заяв|при[её]м заяв|подач[аи] материал|при[её]м материал|submission deadline/i,
    ) ||
    (due && !/регистрац|registration/i.test(x.deadlineLabel || "") && due) ||
    (valid(x.paperDue) && x.paperDue) ||
    first(/полн.*стат|full paper/i) ||
    due ||
    first(/^(регистрация|registration)$/i) ||
    ""
  );
}
export function fitsSubmission(x, status: string, today: string) {
  if (status === "all") return true;
  const due = submissionDate(x);
  if (!due) return status === "unknown" || status === "active";
  return due < today
    ? status === "closed"
    : status === "active" || status === "open";
}
