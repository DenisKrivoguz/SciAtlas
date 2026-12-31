// Merged sources sometimes include calls from several tracks. Keep their dates
// for inspection, but do not reopen the main track on a later abstract deadline.
export function reconcileTrack(x) {
  if (
    !x.paperDue ||
    !x.abstractDue ||
    x.abstractDue <= x.paperDue ||
    !Array.isArray(x.dates)
  )
    return x;
  const earlier = x.dates
    .filter(
      (d) =>
        /^(?:аннотация|abstract(?: submission)?)$/i.test(d?.label) &&
        /^\d{4}-\d\d-\d\d$/.test(d.date) &&
        d.date <= x.paperDue,
    )
    .map((d) => d.date)
    .sort()
    .at(-1);
  if (!earlier) return x;
  return {
    ...x,
    abstractDue: earlier,
    ...(x.deadline === x.abstractDue &&
    /основн.{1,5}трек|main track/i.test(x.deadlineLabel)
      ? { deadline: x.paperDue }
      : {}),
  };
}
// Registration for listeners, payment and notification dates are not paper deadlines.
export function submissionDate(x) {
  x = reconcileTrack(x);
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

// Share only public fields. The entry also contains personal notes, a trip and an application.
export function conferenceCard(x, title: string) {
  const clean = (v) =>
    String(v || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 480);
  const date = (s) =>
    /^\d{4}-\d\d-\d\d$/.test(s || "") && Number.isFinite(Date.parse(s))
      ? s.split("-").reverse().join(".")
      : "";
  let country = "";
  try {
    if (/^[A-Z]{2}$/.test(x.countryCode))
      country =
        new Intl.DisplayNames("ru", { type: "region", fallback: "none" }).of(
          x.countryCode,
        ) || "";
  } catch {}
  const city = clean(x.city);
  const place = [city, city.includes(country) ? "" : country]
    .filter(Boolean)
    .join(", ");
  const range = [date(x.start), x.end > x.start ? date(x.end) : ""]
    .filter(Boolean)
    .join(" – ");
  const due = submissionDate(x);
  let link = "";
  try {
    const u = new URL(x.source);
    if (
      ["https:", "http:"].includes(u.protocol) &&
      !u.username &&
      !u.password
    ) {
      for (const k of [...u.searchParams.keys()])
        if (
          /(?:^utm_|fbclid|gclid|yclid|token|key|auth|session|signature|email|password|secret|credential|^sig$|^code$)/i.test(
            k,
          )
        )
          u.searchParams.delete(k);
      u.hash = "";
      if (u.href.length < 1800) link = u.href;
    }
  } catch {}
  const text = [
    clean(title),
    [range, place].filter(Boolean).join(" · "),
    due
      ? (due === x.abstractDue
          ? "Аннотация"
          : due === x.paperDue
            ? "Статья"
            : /регистрац|registration/i.test(x.deadlineLabel || "")
              ? "Регистрация"
              : "Подача") +
        " до " +
        date(due)
      : "",
    link,
  ]
    .filter(Boolean)
    .join("\n");
  return { text, link };
}
