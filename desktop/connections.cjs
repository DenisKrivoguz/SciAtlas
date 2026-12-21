// Transfer segments use UTC instants and airport time zones, unlike direct services.
const formats = new Map();
function localTime(value, zone) {
  const ms = Date.parse(value);
  if (!zone || !Number.isFinite(ms) || !/(Z|[+-]\d\d:\d\d)$/.test(value))
    return "";
  try {
    if (!formats.has(zone))
      formats.set(
        zone,
        new Intl.DateTimeFormat("sv-SE", {
          timeZone: zone,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
        }),
      );
    const f = Object.fromEntries(
      formats
        .get(zone)
        .formatToParts(ms)
        .map((p) => [p.type, p.value]),
    );
    const wall =
      f.year +
      "-" +
      f.month +
      "-" +
      f.day +
      "T" +
      f.hour +
      ":" +
      f.minute +
      ":" +
      f.second;
    const offset = Math.round((Date.parse(wall + "Z") - ms) / 60000);
    const two = (n) => String(n).padStart(2, "0");
    return (
      wall +
      (offset < 0 ? "-" : "+") +
      two(Math.floor(Math.abs(offset) / 60)) +
      ":" +
      two(Math.abs(offset) % 60)
    );
  } catch {
    return "";
  }
}
const minutes = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 60000);
const span = (m) =>
  [
    Math.floor(m / 60) ? Math.floor(m / 60) + " ч" : "",
    m % 60 ? (m % 60) + " мин" : "",
  ]
    .filter(Boolean)
    .join(" ");
function interval(a, b) {
  const first = a.slice(0, 10),
    last = b.slice(0, 10);
  return (
    a.slice(11, 16) +
    " → " +
    b.slice(11, 16) +
    (first === last ? "" : " · " + last.split("-").reverse().join("."))
  );
}
function flightPrice(s, bag) {
  const p = s.tariffs?.classes?.economy?.price;
  if (!bag && p?.currency === "RUB" && Number.isFinite(p.value) && p.value > 0)
    return {
      amount: p.value,
      priceDate: new Date().toLocaleDateString("sv-SE"),
      minimum: true,
      quote: "Яндекс Расписания · эконом",
    };
  return {};
}
function connection(s, url, leg, date, a, b, bag) {
  if (
    !s.isTransfer ||
    s.isGone ||
    s.cancelType ||
    !Array.isArray(s.segments) ||
    s.segments.length < 2
  )
    return;
  const parts = [],
    via = [],
    waits = [],
    seen = new Set([a]);
  let last = a;
  for (const p of s.segments) {
    const from = p.stationFrom,
      to = p.stationTo;
    if (
      p.transport?.code !== "plane" ||
      p.isGone ||
      p.cancelType ||
      !p.number ||
      !last ||
      from?.settlement?.id !== last ||
      !to?.settlement?.id ||
      seen.has(to.settlement.id)
    )
      return;
    const departure = localTime(p.departure, from.timezone || p.timezoneFrom);
    const arrival = localTime(p.arrival, to.timezone || p.timezoneTo);
    if (!departure || !arrival || minutes(departure, arrival) <= 0) return;
    const prior = parts.at(-1);
    if (prior) {
      const gap = minutes(prior.arrival, departure);
      if (gap <= 0 || !from.settlement.title) return;
      const change = !!(
        prior.endStation &&
        from.id &&
        prior.endStation !== from.id
      );
      if (change && gap < 240) return;
      via.push(from.settlement.title);
      waits.push({ city: from.settlement.title, wait: span(gap), change });
    } else if (!departure.startsWith(date)) return;
    last = to.settlement.id;
    seen.add(last);
    parts.push({
      category: "Самолёт",
      leg,
      departure,
      arrival,
      from: from.settlement.id,
      to: last,
      startStation: from.id,
      endStation: to.id,
      fromCity: from.settlement.title,
      toCity: to.settlement.title,
      date: departure.slice(0, 10),
      number: p.number,
      carrier: p.company?.title,
      title: p.number,
      times: interval(departure, arrival),
      duration: span(minutes(departure, arrival)),
      detail: from.title + " → " + to.title,
      url,
      provider: "Яндекс Расписания",
      ...flightPrice(p, bag),
    });
  }
  if (last !== b) return;
  const departure = parts[0].departure,
    arrival = parts.at(-1).arrival;
  return {
    leg,
    date,
    from: a,
    to: b,
    category: "Самолёт",
    parts,
    waits,
    via: via.join(" → "),
    wait: span(
      waits.reduce(
        (n, _, i) => n + minutes(parts[i].arrival, parts[i + 1].departure),
        0,
      ),
    ),
    departure,
    arrival,
    times: interval(departure, arrival),
    title: parts.map((p) => p.number).join(" + "),
    duration: span(minutes(departure, arrival)),
    url,
    provider: "Яндекс Расписания",
    minimum: true,
    amount: parts.every((p) => p.amount)
      ? parts.reduce((t, p) => t + p.amount, 0)
      : undefined,
  };
}
module.exports = { connection, interval, flightPrice };
