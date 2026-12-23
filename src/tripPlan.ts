export const cabins = ["Плацкарт", "Купе", "СВ", "Сидячий", "Люкс"];

// Filter locally so dates, hotels and other fares survive changes of coach.
export function withCoach(row, allowed: string[] = [], preferred?: string) {
  const train =
    row.parts?.find((p) => p.category === "Поезд") ||
    (row.category === "Поезд" ? row : null);
  if (!train) return row;
  const fares = train.fares || {};
  const choices = Object.keys(fares)
    .filter(
      (k) =>
        Number.isFinite(fares[k]) &&
        fares[k] > 0 &&
        (!allowed.length || allowed.includes(k)),
    )
    .sort((a, b) => fares[a] - fares[b]);
  if (!choices.length) return allowed.length ? null : row;
  const coach =
    preferred && choices.includes(preferred) ? preferred : choices[0];
  const chosen = { ...train, coach, amount: fares[coach], choices, fares };
  if (!row.parts) return chosen;
  const parts = row.parts.map((p) => (p === train ? chosen : p));
  return {
    ...row,
    parts,
    coach,
    choices,
    fares,
    amount: parts.every((p) => p.amount)
      ? parts.reduce((sum, p) => sum + p.amount, 0)
      : undefined,
  };
}
export function rostov(value) {
  const name = String(value || "")
    .split(/[,·]/)[0]
    .trim()
    .replace(/^г\.\s*/i, "");
  return /^(ростов[-– ]на[-– ]дону|rostov[-– ](?:on[-– ]don|na[-– ]donu))$/i.test(
    name,
  );
}
export function mixedRoute(t) {
  return (
    t.train !== false &&
    t.plane !== false &&
    !t.direct &&
    (t.mixed ?? (!!t.via || rostov(t.from) || rostov(t.to)))
  );
}
export function checkInDate(t) {
  if (t.checkIn) return t.checkIn;
  if (
    !t.fixedDeparture &&
    t.depart === t.back &&
    Number.isFinite(Date.parse(t.depart))
  ) {
    return new Date(Date.parse(t.depart) - 86400000).toISOString().slice(0, 10);
  }
  return t.depart;
}
export function params(t) {
  const checkIn = checkInDate(t);
  const f = {
    from: t.from,
    to: t.to,
    depart: t.depart,
    back: t.back,
    plane: t.plane !== false,
    train: t.train !== false,
    hotel: t.hotel !== false,
    ...(t.hotel !== false && checkIn && checkIn !== t.depart
      ? { checkIn }
      : {}),
    direct: !!t.direct,
    bag: !!t.bag,
    ...(t.fixedDeparture ? { fixedDeparture: true } : {}),
    ...(t.location && t.hotel !== false ? { location: t.location } : {}),
  };
  if (!f.plane || !f.train || f.direct) return f;
  const automatic = rostov(t.from) || rostov(t.to);
  // Preserve the saved plan key when its effective routing has not changed.
  if (!mixedRoute(t)) return automatic ? { ...f, mixed: false } : f;
  return {
    ...f,
    ...(t.via ? { via: t.via.trim() } : automatic ? {} : { mixed: true }),
    ...(t.airFirst !== undefined ? { airFirst: t.airFirst } : {}),
  };
}
export function nextCheck(t) {
  const p = t?.plan;
  if (
    !p?.checked ||
    !t.watch ||
    !Number.isFinite(Date.parse(t.depart)) ||
    p.key !== JSON.stringify(params(t))
  )
    return "";
  const last = new Date(p.checked).toLocaleDateString("sv-SE");
  return (
    [60, 30, 14, 7, 2]
      .map((n) =>
        new Date(Date.parse(t.depart) - n * 86400000)
          .toISOString()
          .slice(0, 10),
      )
      .find((d) => d > last) || ""
  );
}
function identity(o) {
  return JSON.stringify([
    o.leg,
    o.date,
    o.title,
    o.times,
    o.parts?.map((p) => p.times),
    o.via,
    o.leg === "hotel"
      ? [o.url?.split("?")[0], o.url?.match(/selected_room_id=([^&]+)/)?.[1]]
      : o.url,
  ]);
}
export function updatePlan(old, key, rows, assistant = false) {
  const selected = { ...old?.selected },
    options = new Map<string, any>();
  if (old?.key !== key) {
    old = null;
    for (const k in selected) delete selected[k];
  }
  const existing = old?.options || [];
  const included = new Set(rows.map((o) => o.leg));
  for (const o of existing) {
    const id = identity(o);
    if (selected[o.leg] === o.id) selected[o.leg] = id;
    if (assistant || o.assistant)
      options.set(id, {
        ...o,
        id,
        stale: o.stale || (!assistant && o.assistant),
      });
    else if (selected[o.leg] === id || !included.has(o.leg))
      options.set(id, { ...o, id, stale: true });
  }
  for (const o of rows) {
    const id = identity(o);
    options.set(id, {
      ...o,
      id,
      ...(o.leg === "hotel" ? { checkedAt: new Date().toISOString() } : {}),
    });
  }
  const now = new Date().toISOString();
  return {
    version: 2,
    key,
    checked: (assistant && old?.checked) || now,
    options: [...options.values()],
    selected,
    coaches: old?.coaches || {},
    done: old?.done || {},
    ai: assistant ? { count: rows.length, checked: now } : old?.ai,
  };
}

// A changed check-in date invalidates accommodation only. An existing
// same-day plan from 0.8.9 has no checkIn key and can still supply tickets.
export function matchingPlan(plan, key) {
  if (plan?.version !== 2) return null;
  if (plan.key === key) return plan;
  try {
    const { checkIn: prev, ...before } = JSON.parse(plan.key),
      { checkIn: next, ...after } = JSON.parse(key);
    if (JSON.stringify(before) !== JSON.stringify(after)) return null;
    const { hotel, ...selected } = plan.selected || {};
    return {
      ...plan,
      key,
      selected,
      options: plan.options.filter((o) => o.leg !== "hotel"),
      stayPending: true,
    };
  } catch {
    return null;
  }
}
