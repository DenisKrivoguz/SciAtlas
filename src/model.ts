import { mergeProceedings } from "../desktop/proceedings.cjs";
import { reconcileTrack } from "./submission";
import { forVisitors } from "../desktop/eventPurpose.cjs";
import { expanded } from "../desktop/participation.cjs";
import { eligible } from "../desktop/audience.cjs";
import { publication } from "../desktop/publication.cjs";
import { affinity, relevant } from "../desktop/topicMatch.cjs";
import { topics } from "./topics";
import { useSyncExternalStore } from "react";
export const api = (window as any).atlas;
export const id = () => crypto.randomUUID();
export const day = (d = new Date()) => d.toLocaleDateString("sv-SE");
export const pretty = (s: string) =>
  s
    ? new Date(s + "T12:00:00").toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
export const sections = {
  events: "Конференции",
  funds: "Финансирование",
  mobility: "Мобильность",
};
export type Kind = keyof typeof sections;
export const kinds = Object.keys(sections) as Kind[];
export type Org = { id: string; name: string; region: string; role: string };
export type Entry = {
  id: string;
  group: Kind;
  countryCode?: string;
  attendance?: string;
  modeQuote?: string;
  modeSource?: string;
  coreRank?: string;
  ccfRank?: string;
  city?: string;
  venue?: string;
  hostShort?: string;
  languages?: string;
  theme?: string;
  agency?: string;
  eligibility?: string;
  requirements?: string;
  documents?: string;
  steps?: string;
  priorities?: string;
  journals?: string;
  indexHistory?: string;
  ieeeRole?: string;
  xploreStatus?: string;
  resultDate?: string;
  deadlineLabel?: string;
  status?: string;
  dates?: { date: string; label: string }[];
  references?: { url: string; title: string }[];
  location?: string;
  submission?: string;
  matchedTopics?: string[];
  changed?: boolean;
  originalTitle?: string;
  titleRu?: string;
  titleEn?: string;
  title: string;
  host: string;
  kind: string;
  source: string;
  place: string;
  terms: string;
  indexing: string;
  fees: string;
  proceedings?: Partial<
    Record<
      "kind" | "price" | "shipping" | "included" | "release",
      { value: string; quote: string; url: string; unit?: string }
    >
  >;
  start: string;
  end: string;
  deadline: string;
  abstractDue: string;
  paperDue: string;
  evidence: string;
  apply: string;
  email: string;
  checked: string;
  dismissed?: boolean;
  star?: boolean;
  calendar?: boolean;
  read?: boolean;
  proposal?: any;
  application?: any;
  trip?: any;
};
type Workspace = {
  exchange?: { date: string; rates: Record<string, number>; checked: string };

  metrics?: Record<string, any>;
  peers?: any[];
  ignoredTopics?: string[];
  welcome: boolean;
  profile: Record<string, string>;
  orgs: Org[];
  primary: string;
  settings: Record<string, string>;
  tags: Record<string, string[]>;
  papers: string[];
  paperMeta?: Record<string, { doi?: string; sources: string[] }>;
  entries: Entry[];
  contacts: any[];
  history: any[];
  filters?: Record<string, any[]>;
  criteria: any;
  results: any;
  suggestions: any[];
};
export const initial: Workspace = {
  welcome: true,
  profile: {},
  orgs: [],
  primary: "",
  settings: { engine: "", model: "qwen3:4b", theme: "system" },
  tags: { research: [], current: [], future: [] },
  papers: [],
  entries: [],
  contacts: [],
  history: [],
  criteria: {},
  results: {},
  suggestions: [],
};
export let db = initial;
let listeners = new Set<() => void>();
export const useDB = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => db,
  );
export async function init() {
  db = (await api.load()) || initial;
  if (!db.profile.country?.trim()) db.profile.country = "Россия";
  if (["Научный коллектив", "Исследователь"].includes(db.profile.status))
    db.profile.status = "Учёный";
  for (const kind of kinds)
    if (
      ["Научный коллектив", "Исследователь"].includes(
        db.criteria[kind]?.audience,
      )
    )
      db.criteria[kind].audience = "Учёный";
  // Recover statements already present in saved source excerpts without a rescan.
  for (const item of db.entries) {
    if (item.group !== "events") continue;
    const parsed = publication(
      [item.evidence, item.terms].filter(Boolean).join(". "),
    );
    item.indexing = [
      ...new Set(
        [item.indexing, parsed.indexing].join("\n").split("\n").filter(Boolean),
      ),
    ].join("\n");
    item.indexHistory ||= parsed.indexHistory;
    item.xploreStatus ||= parsed.xploreStatus;
    item.ieeeRole ||= parsed.ieeeRole;
    Object.assign(item, reconcileTrack(item));
  }
  api.theme(db.settings.theme);
}
export function patch(data: Partial<Workspace>) {
  db = { ...db, ...data };
  listeners.forEach((f) => f());
  api.save(db).catch((e) => alert("Ошибка сохранения. " + e.message));
}
export function change(uid: string, props: Partial<Entry>) {
  patch({
    entries: db.entries.map((x) => (x.id === uid ? { ...x, ...props } : x)),
  });
}
export function addResults(
  group: Kind,
  items: any[],
  criteria: any,
  accumulated?: Set<string>,
  background = false,
) {
  const list = [...db.entries],
    ids = accumulated || new Set<string>();
  for (const x of items) {
    if (
      group === "events" &&
      !criteria?.visitors &&
      !relevant(x, criteria?.topics) &&
      !expanded(x, criteria)
    )
      continue;
    const key = (y: any) =>
      y.title
        .normalize("NFKC")
        .toLowerCase()
        .replace(/ё/g, "е")
        .replace(
          /^(?:международная |всероссийская )?(?:научная |научно-практическая )?конференция\s+/i,
          "",
        )
        .replace(/[^\p{L}\d]/gu, "");
    const same = (y: any) => {
      const a = key(x),
        b = key(y);
      return (
        a === b ||
        (group === "events" &&
          Math.min(a.length, b.length) > 28 &&
          (a.includes(b) || b.includes(a)))
      );
    };
    const i = list.findIndex(
      (y) =>
        y.group === group &&
        (!y.countryCode || !x.countryCode || y.countryCode === x.countryCode) &&
        (same(y) ||
          (criteria?.visitors &&
            forVisitors(y) &&
            x.kind !== "Спутник" &&
            x.start &&
            x.start === y.start &&
            x.source &&
            y.source &&
            x.source.replace(/^https?:\/\/(www\.)?|\/$/g, "") ===
              y.source.replace(/^https?:\/\/(www\.)?|\/$/g, "") &&
            (!x.city || !y.city || x.city === y.city)) ||
          (group === "events" &&
            !!x.source &&
            y.source === x.source &&
            !!x.city &&
            x.city === y.city &&
            !!x.host &&
            x.host === y.host &&
            key(x).slice(0, 12) === key(y).slice(0, 12))) &&
        ((y.start || y.deadline || "") === (x.start || x.deadline || "") ||
          (same(y) &&
            !!x.source &&
            x.source === y.source &&
            Math.abs(
              Date.parse(y.start || y.deadline) -
                Date.parse(x.start || x.deadline),
            ) <
              92 * 86400000 &&
            (group !== "funds" ||
              x.references?.some((r) =>
                y.references?.some((t) => t.url === r.url),
              )))),
    );
    const entry = {
      ...(i < 0 ? { id: id(), read: false } : list[i]),
      ...x,
      group,
      checked: day(),
    };
    if (i >= 0)
      for (const k of Object.keys(x))
        if (
          (!entry[k] || (Array.isArray(entry[k]) && !entry[k].length)) &&
          list[i][k]
        )
          entry[k] = list[i][k];
    if (i >= 0) {
      const previous = list[i];
      if (group === "events")
        entry.proceedings = mergeProceedings(
          previous.proceedings,
          entry.proceedings,
        );
      if (
        [
          "start",
          "deadline",
          "fees",
          "attendance",
          "indexing",
          "venue",
          "abstractDue",
          "paperDue",
        ].some((k) => previous[k] && entry[k] && previous[k] !== entry[k])
      ) {
        entry.changed = true;
        entry.read = false;
      }
      entry.dates = [
        ...new Map(
          [...(previous.dates || []), ...(entry.dates || [])].map((d) => [
            d.label + d.date,
            d,
          ]),
        ).values(),
      ];
      const links = [
        ...(previous.references || []),
        ...(entry.references || []),
      ];
      if (previous.source && previous.source !== entry.source)
        links.push({ title: "Другой источник", url: previous.source });
      entry.references = [
        ...new Map(links.map((l) => [l.url, l])).values(),
      ].filter((l) => l.url !== entry.source);
      if (previous.indexing && !entry.indexing?.includes(previous.indexing))
        entry.indexing = [
          ...new Set(
            [previous.indexing, entry.indexing]
              .filter(Boolean)
              .join("\n")
              .split("\n"),
          ),
        ].join("\n");
      if (previous.fees?.includes("·") && !entry.fees?.includes("·"))
        entry.fees = previous.fees;
    }
    if (group === "events") Object.assign(entry, reconcileTrack(entry));
    if (i >= 0) list[i] = entry;
    else list.unshift(entry);
    if (!entry.dismissed) ids.add(entry.id);
    else ids.delete(entry.id);
  }
  patch({
    entries: list,
    results: background
      ? db.results
      : {
          ...db.results,
          [criteria?.visitors ? "visits" : group]: {
            count: ids.size,
            ids: [...ids],
            criteria,
            date: day(),
          },
        },
  });
  return ids.size;
}
export const region = () =>
  db.orgs.find((x) => x.id === db.primary)?.region || db.profile.home || "";
export const autoTags = () =>
  topics(db.papers).filter((x) => !db.ignoredTopics?.includes(x));
export const allTags = () =>
  Array.from(new Set([...autoTags(), ...Object.values(db.tags).flat()]));
export const currentEventTopics = () =>
  db.criteria.events?.manualTopics
    ? db.criteria.events.topics || []
    : allTags();
export const eventIsVisible = (x: Entry, tags: string[]) =>
  x.group !== "events" ||
  (!x.dismissed &&
    !forVisitors(x) &&
    eligible(x, db.criteria.events?.audience ?? db.profile.status) &&
    affinity(
      x,
      tags,
      db.criteria.events?.focus?.filter((t) => tags.includes(t)),
    ).tier === "matching");
import { combine } from "../desktop/bibliography.cjs";
export const mergeWorks = (records: any[]) =>
  combine(db.papers, records, db.paperMeta);
export const pubInput = () =>
  db.papers
    .slice(0, 120)
    .map((title, i) => ({ n: i + 1, title: title.slice(0, 260) }));
export const fail = (e: any) =>
  String(e.message || e).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    "",
  );
export const stages = [
  "Черновик",
  "К подаче",
  "Подана",
  "Принята",
  "Доработка",
  "Отклонена",
  "Отозвана",
];
export function schedule() {
  return db.entries
    .filter((x) => x.calendar)
    .flatMap((x) =>
      [
        ["Подача тезисов", x.abstractDue],
        ["Полная статья", x.paperDue],
        ["Заявка", x.deadline],
        ["Начало", x.start],
        ["Окончание", x.end],
      ]
        .filter(([, date], i) => date && (i !== 4 || x.end !== x.start))
        .map(([label, date]) => ({ item: x, label, date })),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}
export function calendarFile() {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const esc = (s: string) =>
    s
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/([,;])/g, "\\$1");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SciQuest//RU",
    ...schedule().flatMap(({ item, label, date }) => [
      "BEGIN:VEVENT",
      "UID:" + item.id + "-" + encodeURIComponent(label) + "@sciatlas",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + date.replaceAll("-", ""),
      "SUMMARY:" + esc(label + " · " + item.title),
      "LOCATION:" + esc(item.place),
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

// A rank-only refresh augments existing cards without overwriting the organizer's
// original description, links, or an application that is already in progress.
export function addRanked(items: Entry[], criteria: any) {
  const pending: Entry[] = [];
  const entries = [...db.entries];
  let updated = false;
  const norm = (value: string) =>
    value?.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  for (const row of items) {
    const i = entries.findIndex(
      (x) =>
        x.group === "events" &&
        x.countryCode === row.countryCode &&
        x.start === row.start &&
        ((x.source && x.source === row.source) ||
          [x.title, x.originalTitle, x.titleEn].some(
            (t) => t && norm(t) === norm(row.title),
          )),
    );
    if (i < 0) {
      pending.push(row);
      continue;
    }
    const old = entries[i];
    const merged = {
      ...old,
      coreRank: row.coreRank || old.coreRank,
      ccfRank: row.ccfRank || old.ccfRank,
      dates: [
        ...new Map(
          [...(old.dates || []), ...(row.dates || [])].map((d) => [
            d.label + d.date,
            d,
          ]),
        ).values(),
      ],
      references: [
        ...new Map(
          [...(old.references || []), ...(row.references || [])].map((r) => [
            r.url,
            r,
          ]),
        ).values(),
      ],
    };
    if (JSON.stringify(old) !== JSON.stringify(merged)) {
      entries[i] = merged;
      updated = true;
    }
  }
  if (updated) patch({ entries });
  if (pending.length) addResults("events", pending, criteria, undefined, true);
}
