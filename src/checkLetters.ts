import { api, db, change, type Entry } from "./model";
import { mergeProceedings } from "../desktop/proceedings.cjs";
import { useSyncExternalStore } from "react";
const pending = new Map<string, Promise<boolean>>();
export function checkEntry(x: Entry): Promise<boolean> {
  const key = JSON.stringify([x.id, x.source]);
  const request = pending.get(key);
  if (request) return request;
  const task = load(x).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}
async function load(x: Entry): Promise<boolean> {
  const source = x.source;
  return api
    .eventFacts({
      source: source.replace(/^http:/i, "https:"),
      references: x.references || [],
    })
    .then((f) => {
      const item = db.entries.find((y) => y.id === x.id);
      if (!item || item.dismissed || item.source !== source) return false;
      const update: any = {};
      if (f.modeQuote) {
        update.modeQuote = f.modeQuote;
        update.modeSource = f.modeSource;
        if (f.attendance) update.attendance = f.attendance;
      }
      if (f.proceedings)
        update.proceedings = mergeProceedings(item.proceedings, f.proceedings);
      if (f.range && f.range[0] === item.start && !item.end)
        update.end = f.range[1];
      const due = f.dates?.find((d) => d.label === "Аннотация")?.date;
      if (due && !item.abstractDue) {
        update.abstractDue = due;
        if (!item.deadline) update.deadline = due;
      }
      for (const k of [
        "fees",
        "languages",
        "attendance",
        "indexing",
        "indexHistory",
        "xploreStatus",
        "ieeeRole",
        "submission",
        "venue",
        "email",
        "location",
      ])
        if (
          f[k] &&
          (!item[k] ||
            (k === "fees" && f[k].includes("·") && !item[k].includes("·")))
        )
          update[k] = f[k];
      if (
        f.location &&
        item.trip &&
        !item.trip.plan &&
        item.trip.location == null &&
        item.trip.to === (item.city || item.place)
      )
        update.trip = { ...item.trip, location: f.location };
      if (f.indexing)
        update.indexing = [
          ...new Set(
            [item.indexing, f.indexing].join("\n").split("\n").filter(Boolean),
          ),
        ].join("\n");
      if (f.dates?.length)
        update.dates = [
          ...new Map(
            [...(item.dates || []), ...f.dates].map((d) => [
              d.label + d.date,
              d,
            ]),
          ).values(),
        ];
      if (f.references?.length)
        update.references = [
          ...new Map(
            [...(item.references || []), ...f.references].map((r) => [
              r.url,
              r,
            ]),
          ).values(),
        ];
      for (const key of Object.keys(update))
        if (JSON.stringify(item[key]) === JSON.stringify(update[key]))
          delete update[key];
      if (Object.keys(update).length) change(x.id, update);
      return !!f.sourcesRead;
    })
    .catch(() => false);
}
type Progress = {
  done: number;
  total: number;
  failed: number;
  stopped: boolean;
};
let state: Progress | null = null;
const subscribers = new Set<() => void>();
function publish(next: Progress | null) {
  state = next;
  subscribers.forEach((cb) => cb());
}
export const useLetters = () =>
  useSyncExternalStore(
    (cb) => {
      subscribers.add(cb);
      return () => {
        subscribers.delete(cb);
      };
    },
    () => state,
  );
export function stopLetters() {
  if (state) publish({ ...state, stopped: true });
}
export async function checkLetters(rows: Entry[], toast: (s: string) => void) {
  if (state || !rows.length) return;
  const queue = [...rows];
  publish({ total: queue.length, done: 0, failed: 0, stopped: false });
  async function next() {
    while (state && !state.stopped && queue.length) {
      const x = queue.shift()!;
      const ok = await checkEntry(x);
      if (state)
        publish({
          ...state,
          done: state.done + 1,
          failed: state.failed + Number(!ok),
        });
    }
  }
  try {
    await Promise.all([next(), next()]);
    const end = state as Progress | null;
    if (end)
      toast(
        (end.stopped ? "Проверка остановлена. " : "") +
          "Прочитаны источники для " +
          (end.done - end.failed) +
          " из " +
          end.total +
          " мероприятий" +
          (end.failed ? " · Недоступно " + end.failed : ""),
      );
  } finally {
    publish(null);
  }
}
