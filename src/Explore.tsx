import {
  forVisitors,
  visitKind,
  visitTypes,
} from "../desktop/eventPurpose.cjs";
import { topics as abstractTopics } from "./topics";
import { authorModes, tariff, verification } from "../desktop/decision.cjs";
import { fitsMobility } from "../desktop/mobilityRules.cjs";
import { ranked } from "../desktop/participation.cjs";
import { Carriers } from "./Carriers";
import { conferenceCard, submissionDate, fitsSubmission } from "./submission";
import { DropdownMenu } from "radix-ui";
import { Ellipsis, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Badge } from "@/components/ui/badge";
import {
  FieldGroup,
  FieldSet,
  FieldLegend,
  Field as GroupField,
  FieldTitle,
} from "@/components/ui/field";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import { affinity } from "../desktop/topicMatch.cjs";
import { publicationPrice } from "../desktop/proceedings.cjs";
import {
  checkEntry,
  checkLetters,
  useLetters,
  stopLetters,
} from "./checkLetters";
import { eventFees } from "../desktop/eventFees.cjs";
import { inRub } from "../desktop/exchange.cjs";
import { point } from "../desktop/places.cjs";
import {
  params,
  matchingPlan,
  checkInDate,
  updatePlan,
  nextCheck,
  cabins,
  withCoach,
  mixedRoute,
  rostov,
} from "./tripPlan";
import {
  Undo2,
  TrainFront,
  Hotel,
  Route,
  ArrowRightLeft,
  TicketCheck,
  RefreshCw,
} from "lucide-react";
import { displayTitle, titleSearch, eventNames } from "./eventText";
import {
  eventCodes,
  rankLabel,
  participation,
  Facts,
  agency,
  shortTitle,
  where,
  concise,
} from "./Facts";
import { areas } from "./choices";
import { Countries, flag, nation } from "./choices";
import React, { useState } from "react";
import {
  api,
  db,
  patch,
  change,
  addRanked,
  addResults,
  day,
  pretty,
  allTags,
  eventIsVisible,
  pubInput,
  region,
  stages,
  sections,
  Kind,
  Entry,
  id,
} from "./model";
import { Field, Link, Modal, Tags, Empty, useUI, Reply } from "./ui";
import { eligible, isStudent, audienceOf } from "../desktop/audience.cjs";
import { roles } from "./Personal";
import {
  Search,
  Bookmark,
  ChevronRight,
  CalendarPlus,
  MapPin,
  Plus,
  Sparkles,
  CalendarDays,
  Trash2,
  ArrowRight,
  Landmark,
  Plane,
  SlidersHorizontal,
  ChevronDown,
  X,
  ClipboardList,
  Share,
  Copy,
  Link2,
  ExternalLink,
} from "lucide-react";
const formats = {
  funds: [
    "Все виды",
    "Гранты",
    "Студенческие конкурсы",
    "Стипендии",
    "Премии",
    "Стартапы",
    "Поддержка поездок",
  ],
  events: [
    "Все форматы",
    "Конференции",
    "Симпозиумы",
    "Конгрессы",
    "Семинары",
    "Практикумы",
    "Научные школы",
    "Форумы",
    "Мероприятия-спутники",
  ],
  mobility: [
    "Любые возможности",
    "Стажировки",
    "Принимающие лаборатории",
    "Научные школы",
    "Экспедиции",
    "Академические обмены",
    "Стипендии",
  ],
};
export const regions = () => [
  ...new Set(
    [region(), db.profile.home, ...db.orgs.map((x) => x.region)].filter(
      Boolean,
    ),
  ),
];
export function Explore({
  group,
  visitors = false,
}: {
  group: Kind;
  visitors?: boolean;
}) {
  const { run, busy, toast, go, open, firstSearch } = useUI();
  React.useEffect(() => {
    if (group === "events" && !visitors && firstSearch?.current && !busy) {
      firstSearch.current = false;
      start();
    }
  }, [group, visitors, firstSearch, busy]);
  const [view, setView] = useState(visitors ? "all" : "matching");
  const filters = React.useRef<HTMLDivElement>(null);
  const filterButton = React.useRef<HTMLButtonElement>(null);
  const filterId = React.useId();
  const [expanded, setExpanded] = useState(false);
  React.useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.metaKey &&
        e.shiftKey &&
        e.code === "KeyF" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        e.stopPropagation();
        filterButton.current?.click();
      }
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);

  const criteriaKey = visitors ? "visits" : group;
  const saved =
    db.criteria[criteriaKey] ||
    (visitors
      ? {
          countries: db.criteria.events?.countries,
          period: db.criteria.events?.period,
          from: db.criteria.events?.from,
          to: db.criteria.events?.to,
        }
      : {});
  const year = new Date().getFullYear() + 1;
  const preset = saved.period || (saved.from || saved.to ? "custom" : "12");
  const now = new Date(),
    end = new Date(now);
  if (["3", "6", "12"].includes(preset)) {
    end.setMonth(now.getMonth() + Number(preset) + 1, 0);
    end.setDate(Math.min(now.getDate(), end.getDate()));
  }
  const dates =
    preset === "custom"
      ? { from: saved.from, to: saved.to }
      : preset === "year"
        ? { from: year + "-01-01", to: year + "-12-31" }
        : { from: day(now), to: day(end) };
  const periods = [
    ["3", "3 месяца"],
    ["6", "Полгода"],
    ["12", "Год"],
    ["year", year + " год"],
    ["custom", "Свои даты"],
  ];
  const topicKey = (s: string) =>
    s.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("ru");
  const uniqueTopics = (values: string[]) => [
    ...new Map(
      values.filter((x) => x.trim()).map((x) => [topicKey(x), x.trim()]),
    ).values(),
  ];
  const [base, setBase] = useState("");
  const [rank, setRank] = useState("");
  const [rankState, setRankState] = useState("");
  const criteria = {
    ...saved,
    ...(group === "events"
      ? {
          visitors,
          ieee: !visitors && base.startsWith("IEEE"),
          rank: visitors ? "" : rank,
        }
      : {}),
    ...dates,
    countries: saved.countries || ["RU"],
    scope: saved.scope || "Все уровни",
    region:
      group === "funds" &&
      (saved.countries || ["RU"]).length === 1 &&
      (saved.countries || ["RU"])[0] === "RU"
        ? (saved.region ?? region())
        : "",
    extra: group === "events" ? "" : saved.extra,
    audience: visitors ? "" : (saved.audience ?? db.profile.status ?? ""),
    topics: visitors
      ? []
      : uniqueTopics(saved.manualTopics ? saved.topics || [] : allTags()),
  };
  const update = (key, v) =>
    patch({
      criteria: {
        ...db.criteria,
        [criteriaKey]: {
          ...saved,
          [key]: v,
          ...(key === "topics" ? { manualTopics: !!v } : {}),
        },
      },
    });
  // A rating selection runs a lightweight directory lookup, not a new web search.
  const rankQuery =
    group === "events" && !visitors && view !== "removed" && rank
      ? JSON.stringify({
          rank,
          countries: criteria.countries,
          from: criteria.from,
          to: criteria.to,
          topics: criteria.topics,
          q: criteria.q || "",
        })
      : "";
  React.useEffect(() => {
    if (!rankQuery) {
      setRankState("");
      return;
    }
    const input = JSON.parse(rankQuery);
    if (!input.from || !input.to || input.from > input.to) {
      setRankState("");
      return;
    }
    let current = true;
    setRankState("Сверяю рейтинг…");
    const timer = setTimeout(() => {
      api
        .rankEvents(input)
        .then((rows) => {
          if (!current) return;
          addRanked(rows, input);
          setRankState("");
        })
        .catch(() => {
          if (current)
            setRankState(
              "CCF DDL недоступен. Показаны сохранённые результаты.",
            );
        });
    }, 220);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [rankQuery]);
  const pickedRegions = criteria.region.split(/,\s*/).filter(Boolean);
  const [submission, setSubmission] = useState("active");
  const today = day();
  const [selectedAgency, chooseAgency] = useState("");
  const [selected, pick] = useState("");
  const [draft, setDraft] = useState("");
  const [abstractOpen, showAbstract] = useState(false);
  const derived = abstractTopics(draft.split(/[.!?\n]+/)).slice(0, 10);
  const [filterName, nameFilter] = useState("");
  const presets = db.filters?.[criteriaKey] || [];
  const savePresets = (list: any[]) =>
    patch({ filters: { ...db.filters, [criteriaKey]: list } });
  function applyAbstract() {
    if (!derived.length) return;
    patch({
      criteria: {
        ...db.criteria,
        [criteriaKey]: {
          ...saved,
          q: "",
          manualTopics: true,
          topics: derived,
          focus: [],
        },
      },
    });
    setDraft("");
    showAbstract(false);
    setView("matching");
  }

  const stored = db.entries.filter(
    (x) =>
      x.group === group && (group !== "events" || visitors === forVisitors(x)),
  );
  const letters = useLetters();
  const toCheck =
    group === "events" && !visitors
      ? stored.filter(
          (x) =>
            !x.dismissed &&
            /^https?:\/\//i.test(x.source) &&
            (!(x.end || x.start) || (x.end || x.start) >= today),
        )
      : [];
  const entries = stored.filter((x) => {
    if (group === "events" && view === "removed") return x.dismissed;
    if (x.dismissed) return false;
    if (view === "star") return x.star && ranked(x, rank);

    if (view === "all" && group !== "events") return true;
    if (group === "mobility") return fitsMobility(x, criteria);
    if (group === "events" && !visitors && !eligible(x, criteria.audience))
      return false;
    if (!x.countryCode && group === "funds") return false;
    if (!x.countryCode)
      return (
        !x.source &&
        (!visitors ||
          !criteria.type ||
          criteria.type === visitTypes[0] ||
          visitKind(x) === criteria.type)
      );
    if (!criteria.countries.includes(x.countryCode)) return false;
    const date = group === "funds" ? x.deadline : x.start || x.deadline;
    if (
      date &&
      (((group !== "funds" && x.end) || date) < criteria.from ||
        date > criteria.to)
    )
      return false;
    if (group === "events") {
      if (
        criteria.q?.trim() &&
        ![
          titleSearch(x),
          visitors && /конгресс[а]? молодых уч[её]ных/i.test(x.title)
            ? "КМУ"
            : "",
          x.kind,
          x.city,
          x.hostShort,
          x.host,
          x.theme,
          x.place,
          x.terms,
          eventCodes(x),
          (x as any).evidence,
        ]
          .join(" ")
          .toLowerCase()
          .replace(/ё/g, "е")
          .includes(criteria.q.trim().toLowerCase().replace(/ё/g, "е")) &&
        !(
          db.results[criteriaKey]?.criteria?.q === criteria.q &&
          db.results[criteriaKey]?.ids.includes(x.id)
        )
      )
        return false;
      if (
        criteria.language &&
        !x.languages?.toLowerCase().includes(criteria.language)
      )
        return false;
      if (
        (criteria.participation &&
          !authorModes(x).some((m) =>
            criteria.participation === "remote"
              ? m !== "очно"
              : m === criteria.participation,
          )) ||
        (!visitors && !ranked(x, rank))
      )
        return false;
      if (
        criteria.cost &&
        !(
          criteria.participation === "remote"
            ? authorModes(x).filter((m) => m !== "очно")
            : criteria.participation
              ? [criteria.participation]
              : ["", ...authorModes(x)]
        ).some((m) => tariff(x, m).fee === 0)
      )
        return false;
      const p = x.proceedings;
      if (
        !visitors &&
        ((saved.material === "book" && !p?.kind) ||
          (saved.material === "abstract" &&
            p?.kind?.value !== "Сборник тезисов") ||
          (saved.material === "paper" && p?.kind?.value !== "Сборник статей") ||
          (saved.material === "included" &&
            !(p?.included || p?.price?.value === "Бесплатно")))
      )
        return false;
      if (visitors)
        return (
          !criteria.type ||
          criteria.type === visitTypes[0] ||
          visitKind(x) === criteria.type
        );
      const kind = [
        "",
        "Конференция",
        "Симпозиум",
        "Конгресс",
        "Семинар",
        "Практикум",
        "Научная школа",
        "Форум",
        "Мероприятие-спутник",
      ][formats.events.indexOf(criteria.type)];
      if (kind && x.kind && !x.kind.toLowerCase().includes(kind.toLowerCase()))
        return false;
    }
    return true;
  });
  const agencies = Array.from(new Set(entries.map(agency)));
  const beforeDeadline = entries
    .filter(
      (x) =>
        visitors ||
        !base ||
        (base === "IEEE"
          ? eventCodes(x).includes("IEEE")
          : eventCodes(x)
              .split(" · ")
              .includes(base === "Web of Science" ? "WoS" : base)),
    )
    .filter(
      (x) =>
        group !== "funds" ||
        !agencies.includes(selectedAgency) ||
        agency(x) === selectedAgency,
    );
  const filtered = beforeDeadline.filter(
    (x) =>
      group !== "events" ||
      visitors ||
      view === "removed" ||
      fitsSubmission(x, submission, today),
  );
  const byTopic =
    group === "events" && (view === "related" || view === "matching");
  const focus = (saved.focus || []).filter((t) => criteria.topics.includes(t));
  const shown = byTopic
    ? filtered.filter((x) => affinity(x, criteria.topics, focus).tier === view)
    : filtered;
  shown.sort(
    (a, b) =>
      (group === "funds"
        ? a.deadline
        : a.start || a.deadline || "9999"
      )?.localeCompare(
        (group === "funds" ? b.deadline : b.start || b.deadline) || "9999",
      ) || 0,
  );
  const current = shown.find((x) => x.id === selected) || shown[0];
  const periodLabel = periods.find(([k]) => k === preset)?.[1];
  const countryLabel = criteria.countries.map(nation).join(", ");
  const topicCount = criteria.topics.length;
  const plural = new Intl.PluralRules("ru").select(topicCount);
  const topicSummary = topicCount
    ? topicCount +
      " " +
      (plural === "one" ? "тема" : plural === "few" ? "темы" : "тем")
    : "Все темы";
  function start() {
    if (busy) return;
    if (
      preset === "custom" &&
      (!criteria.from || !criteria.to || criteria.from > criteria.to)
    ) {
      filters.current?.showPopover();
      filters.current
        ?.querySelector<HTMLInputElement>("input[type=date]")
        ?.focus();
      return toast("Проверьте даты");
    }
    filters.current?.hidePopover();
    filterButton.current?.closest(".scroll")?.scrollTo({ top: 0 });
    if (visitors) setView("all");
    else if (!["all", "related"].includes(view)) setView("matching");
    chooseAgency("");
    pick("");

    run(
      "search",
      {
        group,
        раздел: visitors ? "Мероприятия" : sections[group],
        ...criteria,
        ...(group === "funds"
          ? {
              студенческиеПрограммы:
                criteria.type === "Студенческие конкурсы" ||
                isStudent(criteria.audience)
                  ? "Искать доступные студентам программы"
                  : "Исключить программы исключительно для студентов",
            }
          : {}),
        источники:
          group === "funds"
            ? "Ищи по разным организаторам. Охвати федеральные, региональные и муниципальные конкурсы, университеты, отраслевые ведомства, фонды, научные общества, технопарки и корпоративные программы. Для студентов проверь дополнительно инженерные, исследовательские, молодёжные и инновационные конкурсы, премии, стипендии, стартапы. Не выдавай студенческие конкурсы участникам других категорий, если они не выбраны явно. Проверяй действующий приём, возраст, форму обучения и регион допуска по положению. Покажи, как связано участие с регионом проживания, учёбы или работы."
            : "Ищи по официальным сайтам, с учётом срока и профиля участника.",
      },
      (r) => {
        const count = addResults(group, r.items, criteria);
        if (r.localProblem)
          return toast(r.localProblem + " · Сохранено " + count);
        toast(
          "Результатов · " +
            count +
            (r.missed?.[0] === "веб-поиск с ИИ"
              ? group === "funds"
                ? " · официальные каталоги"
                : " · сайты организаторов"
              : r.missed?.length
                ? " · Не проверено групп: " + r.missed.length
                : "") +
            (r.unavailable?.length
              ? " · Недоступны " + r.unavailable.join(", ")
              : ""),
        );
      },
    );
  }
  return (
    <>
      <section className="searchbox row" aria-label="Поиск">
        <div className="queryBox row">
          <Search className="muted" />
          <input
            className="query"
            aria-label="Поисковый запрос"
            placeholder={
              group === "funds"
                ? "Тема проекта или название конкурса"
                : group === "events"
                  ? visitors
                    ? "Поиск событий"
                    : "Тема или название конференции"
                  : "Обмен, стажировка, вуз или город"
            }
            onPaste={(e) => {
              const s = e.clipboardData.getData("text");
              if (group === "events" && !visitors && s.trim().length > 180) {
                e.preventDefault();
                setDraft(s);
                showAbstract(true);
                filters.current?.showPopover();
              }
            }}
            value={saved.q || ""}
            onChange={(e) => update("q", e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !busy) start();
            }}
          />
          {saved.q && (
            <button
              className="plain"
              aria-label="Очистить запрос"
              onClick={() => update("q", "")}
            >
              <X />
            </button>
          )}
        </div>
        <button
          ref={filterButton}
          className="filtersButton"
          aria-label="Фильтры"
          aria-controls={filterId}
          aria-expanded={expanded}
          popoverTarget={filterId}
          title={[
            countryLabel,
            periodLabel,
            criteria.type,
            criteria.audience,
            "⇧⌘F",
          ]
            .filter(Boolean)
            .join(" · ")}
        >
          <SlidersHorizontal />
          Фильтры
          <span className="filterSummary">
            {flag(criteria.countries[0])}
            {criteria.countries.length > 1
              ? " +" + (criteria.countries.length - 1)
              : ""}{" "}
            · {periodLabel} {!visitors && " · " + topicSummary}
          </span>
          <ChevronDown />
        </button>
        <button className="primary" disabled={!!busy} onClick={start}>
          Найти
        </button>
        <div
          className="searchFilters"
          popover="auto"
          ref={filters}
          id={filterId}
          aria-label="Фильтры поиска"
          onToggle={(e) => {
            setExpanded(e.currentTarget.matches(":popover-open"));
            e.currentTarget.scrollTop = 0;
          }}
        >
          <div className="filterTop row">
            <strong>Параметры поиска</strong>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Закрыть фильтры"
              onClick={() => filters.current?.hidePopover()}
            >
              <X />
            </Button>
          </div>
          <details className="requirements">
            <summary>
              Мои фильтры{presets.length ? " · " + presets.length : ""}
            </summary>
            {presets.map((f) => (
              <div key={f.name} className="row">
                <Button
                  className="grow truncate justify-start"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    patch({
                      criteria: { ...db.criteria, [criteriaKey]: f.value },
                    });
                    setBase(f.base || "");
                    setRank(f.rank || "");
                    setSubmission(f.submission || "active");
                    setView(f.view || (visitors ? "all" : "matching"));
                    chooseAgency(f.agency || "");
                    nameFilter(f.name);
                    filters.current?.hidePopover();
                  }}
                >
                  {f.name}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={"Удалить фильтр " + f.name}
                  onClick={() =>
                    savePresets(presets.filter((v) => v.name !== f.name))
                  }
                >
                  <X />
                </Button>
              </div>
            ))}
            <div className="row">
              <input
                aria-label="Название фильтра"
                placeholder="Название фильтра"
                className="min-w-0 grow"
                maxLength={45}
                value={filterName}
                onChange={(e) => nameFilter(e.target.value)}
              />
              <Button
                size="sm"
                variant="outline"
                disabled={!filterName.trim()}
                onClick={() => {
                  const name = filterName.trim();
                  savePresets([
                    {
                      name,
                      value: saved,
                      base,
                      rank,
                      submission,
                      view,
                      agency: selectedAgency,
                    },
                    ...presets.filter((f) => f.name !== name),
                  ]);
                  nameFilter("");
                }}
              >
                {presets.some((f) => f.name === filterName.trim())
                  ? "Обновить фильтр"
                  : "Сохранить фильтр"}
              </Button>
            </div>
          </details>
          {group === "events" && !visitors && (
            <details
              className="requirements"
              open={abstractOpen}
              onToggle={(e) => showAbstract(e.currentTarget.open)}
            >
              <summary>По аннотации</summary>
              <div className="flex flex-col gap-2 mt-2">
                <textarea
                  aria-label="Аннотация для подбора"
                  placeholder="Вставьте аннотацию статьи"
                  value={draft}
                  rows={4}
                  onChange={(e) => setDraft(e.target.value)}
                />
                {draft.trim() && (
                  <div className="flex flex-wrap gap-1">
                    {derived.length ? (
                      derived.map((t) => (
                        <Badge key={t} variant="secondary">
                          {t}
                        </Badge>
                      ))
                    ) : (
                      <small>Совпадений нет. Добавьте темы вручную.</small>
                    )}
                  </div>
                )}
                <div className="row">
                  <small className="grow">В поиск попадут только темы</small>
                  <Button
                    size="sm"
                    disabled={!derived.length}
                    onClick={applyAbstract}
                  >
                    Применить темы
                  </Button>
                </div>
              </div>
            </details>
          )}
          <div
            className={
              visitors ? "grid grid-cols-2 gap-3" : "grid grid-cols-3 gap-3"
            }
          >
            <Field
              label="Формат"
              options={visitors ? visitTypes : formats[group]}
              value={saved.type}
              on={(v) => update("type", v)}
            />
            {!visitors && (
              <Field
                label="Участник"
                options={[
                  [
                    "profile",
                    "Мой профиль" +
                      (db.profile.status ? " · " + db.profile.status : ""),
                  ],
                  ["", "Любой статус"],
                  ...roles,
                ]}
                value={saved.audience ?? "profile"}
                on={(v) => update("audience", v === "profile" ? undefined : v)}
              />
            )}
            <Field
              label="Период"
              value={preset}
              on={(v) => update("period", v)}
              options={periods}
            />
          </div>
          <div className="row flex-wrap">
            <Countries
              values={criteria.countries}
              on={(v) => update("countries", v)}
            />
          </div>
          {group === "funds" &&
            criteria.countries.length === 1 &&
            criteria.countries.includes("RU") && (
              <div className="geoRow">
                <b>Регион России</b>
                <div className="row flex-wrap">
                  <button
                    className={
                      "chip " + (!pickedRegions.length ? "selected" : "")
                    }
                    onClick={() => update("region", "")}
                  >
                    Все регионы
                  </button>
                  {Array.from(
                    new Set<string>([...pickedRegions, ...regions()]),
                  ).map((r) => (
                    <button
                      key={r}
                      className={
                        "chip " + (pickedRegions.includes(r) ? "selected" : "")
                      }
                      aria-pressed={pickedRegions.includes(r)}
                      onClick={() =>
                        update(
                          "region",
                          (pickedRegions.includes(r)
                            ? pickedRegions.filter((x) => x !== r)
                            : [...pickedRegions, r]
                          ).join(", "),
                        )
                      }
                    >
                      {r}
                      {pickedRegions.includes(r) && <X />}
                    </button>
                  ))}
                  <select
                    aria-label="Добавить регион"
                    value=""
                    onChange={(e) => {
                      if (e.target.value)
                        update(
                          "region",
                          [...pickedRegions, e.target.value].join(", "),
                        );
                    }}
                  >
                    <option value="">+ Регион</option>
                    {areas
                      .filter((x) => !pickedRegions.includes(x))
                      .sort((a, b) => a.localeCompare(b, "ru"))
                      .map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                  </select>
                </div>
              </div>
            )}
          {group === "funds" && (
            <div className="row">
              <Field
                label="Уровень программы"
                options={[
                  "Все уровни",
                  "Международные",
                  "Федеральные",
                  "Региональные",
                  "Муниципальные",
                  "Вузовские",
                ]}
                value={criteria.scope}
                on={(v) => update("scope", v)}
              />
              <Field
                label="Допуск по региону"
                options={[
                  "Любое основание",
                  "Место работы",
                  "Место учёбы",
                  "Место проживания",
                ]}
                value={saved.basis}
                on={(v) => update("basis", v)}
              />
            </div>
          )}
          <div
            className={preset === "custom" ? "grid grid-cols-3 gap-3" : "row"}
          >
            {preset === "custom" && (
              <>
                <Field
                  type="date"
                  label="С"
                  value={saved.from}
                  on={(v) => update("from", v)}
                />
                <Field
                  type="date"
                  label="По"
                  value={saved.to}
                  on={(v) => update("to", v)}
                />
              </>
            )}
            {group !== "events" && (
              <Field
                label={group === "mobility" ? "Пожелания" : "Финансирование"}
                placeholder={
                  group === "mobility"
                    ? "Сроки, стипендия…"
                    : "Размер поддержки…"
                }
                value={saved.extra}
                on={(v) => update("extra", v)}
              />
            )}
          </div>
          {group === "events" && !visitors && (
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Участие"
                options={[
                  ["", "Любое"],
                  ["очно", "Очное"],
                  ["онлайн", "Онлайн"],
                  ["заочно", "Заочное"],
                  ["remote", "Без поездки"],
                ]}
                value={saved.participation}
                on={(v) => update("participation", v)}
              />
              <Field
                label="Рабочий язык"
                options={[
                  ["", "Любой"],
                  ["русск", "Русский"],
                  ["англ", "Английский"],
                ]}
                value={saved.language}
                on={(v) => update("language", v)}
              />
              <Field
                label="Оргвзнос"
                options={[
                  ["", "Любой"],
                  ["Бесплатно", "Без взноса"],
                ]}
                value={saved.cost}
                on={(v) => update("cost", v)}
              />
              <Field
                label="Публикация"
                options={[
                  ["", "Любая"],
                  ["book", "Есть сборник"],
                  ["abstract", "Сборник тезисов"],
                  ["paper", "Сборник статей"],
                  ["included", "Без доплаты"],
                ]}
                value={saved.material}
                on={(v) => update("material", v)}
              />
            </div>
          )}
          {!visitors && (
            <div>
              <div className="row">
                <h4>Темы поиска · {topicCount}</h4>
                <button
                  className="textlink ml-auto"
                  disabled={!topicCount}
                  onClick={() => update("topics", [])}
                >
                  Убрать все
                </button>
                <button
                  className="textlink"
                  onClick={() => update("topics", undefined)}
                >
                  Из профиля
                </button>
              </div>
              <Tags
                compact
                values={criteria.topics}
                on={(v) => update("topics", uniqueTopics(v))}
              />
            </div>
          )}
          {group === "events" && topicCount > 1 && (
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button variant="ghost">
                  <SlidersHorizontal data-icon="inline-start" />
                  Главные темы
                  {saved.focus?.length
                    ? " · " +
                      saved.focus.filter((t) => criteria.topics.includes(t))
                        .length
                    : ""}
                  <ChevronDown data-icon="inline-end" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <small>
                  Остальные совпадения попадут в «Смежные». Без выбора действует
                  автоматический подбор.
                </small>
                <ToggleGroup
                  type="multiple"
                  className="flex-wrap"
                  aria-label="Главные темы"
                  variant="outline"
                  value={(saved.focus || []).filter((t) =>
                    criteria.topics.includes(t),
                  )}
                  onValueChange={(v) => update("focus", v)}
                >
                  {criteria.topics.map((t) => (
                    <ToggleGroupItem value={t} key={t}>
                      {t}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </CollapsibleContent>
            </Collapsible>
          )}
          {toCheck.length > 0 && (
            <button
              type="button"
              className="textlink"
              disabled={!!letters || !!busy}
              title="Все предстоящие мероприятия в каталоге"
              onClick={() => {
                filters.current?.hidePopover();
                void checkLetters(toCheck, toast);
              }}
            >
              <RefreshCw />
              Сверить публикации · {toCheck.length}
            </button>
          )}
          <div className="filterBottom">
            <Button
              variant="secondary"
              onClick={() => filters.current?.hidePopover()}
            >
              Готово
            </Button>
            <Button disabled={!!busy} onClick={start}>
              <Search data-icon="inline-start" />
              Найти
            </Button>
          </div>
        </div>
      </section>
      {group === "events" && letters && (
        <div className="row" role="status">
          <small>
            Публикации · {letters.done} из {letters.total}
          </small>
          <progress
            className="min-w-0 grow"
            value={letters.done}
            max={letters.total}
          />
          <button
            className="textlink"
            disabled={letters.stopped}
            onClick={stopLetters}
          >
            {letters.stopped ? "Остановка…" : "Остановить"}
          </button>
        </div>
      )}
      {group === "funds" && !db.settings.engine && (
        <button className="notice" onClick={() => go("settings")}>
          Подключите ChatGPT или Qwen для поиска <ChevronRight />
        </button>
      )}
      <div className={"row resultHeading" + (visitors ? " visitsBar" : "")}>
        {group === "events" ? (
          <ToggleGroup
            className="eventViews"
            aria-label="Показать"
            type="single"
            value={view}
            spacing={1}
            onValueChange={(v) => {
              if (v) {
                setView(v);
              }
            }}
          >
            {!visitors && (
              <ToggleGroupItem value="matching">Для меня</ToggleGroupItem>
            )}
            {!visitors && (
              <ToggleGroupItem value="related">Смежные</ToggleGroupItem>
            )}
            <ToggleGroupItem value="all">Все</ToggleGroupItem>
            <ToggleGroupItem value="star" aria-label="Избранное">
              <Bookmark />
            </ToggleGroupItem>
            {(view === "removed" || stored.some((x) => x.dismissed)) && (
              <ToggleGroupItem
                value="removed"
                aria-label="Удалённые"
                title="Удалённые"
              >
                <Trash2 />
              </ToggleGroupItem>
            )}
          </ToggleGroup>
        ) : (
          <select
            aria-label="Показать"
            className="agencySelect"
            value={view}
            onChange={(e) => setView(e.target.value)}
          >
            <option value="matching">По фильтрам</option>
            <option value="all">Весь каталог</option>
            <option value="star">Избранное</option>
          </select>
        )}
        <Badge variant="secondary">{shown.length}</Badge>
        {visitors && view === "all" && (
          <Button
            variant={saved.q === "КМУ" ? "secondary" : "outline"}
            size="sm"
            onClick={() =>
              patch({
                criteria: {
                  ...db.criteria,
                  visits: {
                    ...saved,
                    q: saved.q === "КМУ" ? "" : "КМУ",
                    type: visitTypes[0],
                  },
                },
              })
            }
          >
            КМУ и спутники
          </Button>
        )}
        {visitors && view === "all" && (
          <select
            className="agencySelect"
            aria-label="Вид мероприятия"
            value={saved.type || visitTypes[0]}
            onChange={(e) => update("type", e.target.value)}
          >
            {visitTypes.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        )}
        {group === "events" && !visitors && view !== "removed" && (
          <div className="eventFilters">
            <select
              aria-label="Срок подачи"
              className="agencySelect"
              value={submission}
              onChange={(e) => setSubmission(e.target.value)}
            >
              <option value="active">Без закрытых</option>
              <option value="open">Срок не истёк</option>
              <option value="closed">Срок прошёл</option>
              <option value="unknown">Срок неизвестен</option>
              <option value="all">Все сроки</option>
            </select>
            {!visitors && (
              <select
                aria-label="Индексация"
                className="agencySelect"
                value={base}
                onChange={(e) => setBase(e.target.value)}
              >
                <option value="">Все издания</option>
                {[
                  "РИНЦ",
                  "ВАК",
                  "Scopus",
                  "Web of Science",
                  "IEEE",
                  "IEEE Xplore",
                  "EI",
                ].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            )}
            {!visitors && (
              <select
                className="agencySelect"
                aria-label="Рейтинг конференций"
                value={rank}
                onChange={(e) => setRank(e.target.value)}
              >
                <option value="">Рейтинг</option>
                <option value="top">A* и A</option>
                <option value="A*">CORE A*</option>
                <option value="A">CORE A</option>
                <option value="ccfA">CCF A</option>
              </select>
            )}
            <select
              className="agencySelect"
              aria-label="Участие в результатах"
              value={criteria.participation || ""}
              onChange={(e) => update("participation", e.target.value)}
            >
              <option value="">Участие</option>
              <option value="remote">Без поездки</option>
              <option value="заочно">Заочно</option>
              <option value="очно">Очно</option>
              <option value="онлайн">Онлайн</option>
            </select>
          </div>
        )}
        {group === "mobility" && view === "matching" && (
          <label className="check">
            <input
              type="checkbox"
              checked={!!saved.datedOnly}
              onChange={(e) => update("datedOnly", e.target.checked)}
            />
            Только с известным сроком
          </label>
        )}
        {group === "funds" && agencies.length > 1 && (
          <select
            className="agencySelect"
            aria-label="Фонд"
            value={agencies.includes(selectedAgency) ? selectedAgency : ""}
            onChange={(e) => chooseAgency(e.target.value)}
          >
            <option value="">Все фонды</option>
            {agencies.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        )}
      </div>
      {group === "events" && !visitors && rank && rankState && (
        <small role="status">{rankState}</small>
      )}
      {group === "funds" && current ? (
        <div className="fundSplit">
          <Rows
            items={shown}
            picked={current.id}
            choose={(uid) => {
              pick(uid);
              change(uid, { read: true });
            }}
          />
          <section className="inspector stack" key={current.id}>
            <h3>{current.title}</h3>
            <Facts x={current} />
            <div className="row flex-wrap">
              <Link url={current.source}>Условия конкурса</Link>
              <Link url={current.apply}>Форма подачи</Link>
            </div>
            <div className="row flex-wrap">
              <button className="primary" onClick={() => open(current.id)}>
                <ClipboardList />
                {current.application ? "Моя заявка" : "Открыть конкурс"}
              </button>
              <button
                disabled={!!busy}
                onClick={() =>
                  run(
                    "grant",
                    {
                      конкурс: current.title,
                      условия: current.requirements || current.terms,
                      ссылка: current.source,
                      работы: pubInput(),
                      темы: allTags(),
                    },
                    (r) => change(current.id, { proposal: r }),
                  )
                }
              >
                <Sparkles />
                Подобрать тему
              </button>
            </div>
            <Reply data={current.proposal} />
          </section>
        </div>
      ) : (
        <Rows
          items={shown}
          dismissible={group === "events"}
          empty={
            byTopic && filtered.length ? (
              <button className="textlink" onClick={() => setView("all")}>
                Показать все по этим фильтрам · {filtered.length}
              </button>
            ) : group === "events" &&
              beforeDeadline.length &&
              !filtered.length ? (
              <button className="textlink" onClick={() => setSubmission("all")}>
                Показать все сроки · {beforeDeadline.length}
              </button>
            ) : visitors ? (
              view === "star" ? (
                "В избранном пока пусто"
              ) : view === "removed" ? (
                "Нет удалённых мероприятий"
              ) : (
                "По этим фильтрам мероприятий пока нет"
              )
            ) : view === "removed" ? (
              "Нет удалённых конференций"
            ) : entries.length ? (
              "По этим условиям совпадений нет"
            ) : view === "star" ? (
              "В избранном пока пусто"
            ) : stored.length ? (
              "По этим условиям совпадений нет"
            ) : (
              "Здесь появятся найденные объявления"
            )
          }
        />
      )}
    </>
  );
}
function listDate(value: string) {
  if (api.platform === "android" && /^\d{4}-\d{2}-\d{2}$/.test(value))
    return value.split("-").reverse().join(".");
  return pretty(value);
}
function ResultAction({ x, active, reveal, enabled, children }: any) {
  const start = React.useRef<any>(null);
  const block = React.useRef(false);
  const timer = React.useRef<any>(null);
  const clear = () => {
    clearTimeout(timer.current);
    start.current = null;
  };
  React.useEffect(() => clear, []);
  if (!enabled) return children;
  const title = x.dismissed ? "Восстановить" : "Удалить из найденных";
  const hide = () => {
    change(x.id, { dismissed: !x.dismissed });
    reveal("");
  };
  return (
    <div
      className="resultAction"
      data-open={active}
      onKeyDown={(e) => {
        if (e.key === "Escape") reveal("");
        if (e.key === "Delete" || e.key === "Backspace") {
          e.preventDefault();
          reveal(x.id);
        }
      }}
    >
      <div
        className="resultSwipe"
        onContextMenu={(e) => {
          e.preventDefault();
          clear();
          reveal(x.id);
        }}
        onPointerDown={(e) => {
          clear();
          block.current = false;
          if (!e.isPrimary || e.button !== 0) return;
          start.current = { x: e.clientX, y: e.clientY };
          timer.current = setTimeout(() => {
            if (start.current) {
              block.current = true;
              reveal(x.id);
            }
          }, 520);
        }}
        onPointerCancel={clear}
        onPointerMove={(e) => {
          if (!start.current) return;
          const dx = e.clientX - start.current.x,
            dy = e.clientY - start.current.y;
          if (Math.abs(dx) + Math.abs(dy) > 9) clearTimeout(timer.current);
          if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
            clear();
            return;
          }
          if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
            block.current = true;
            reveal(dx < 0 ? x.id : "");
            clear();
          }
        }}
        onPointerUp={clear}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") clear();
        }}
        onClickCapture={(e) => {
          if (block.current || (active && !x.dismissed)) {
            e.preventDefault();
            e.stopPropagation();
            if (!block.current) reveal("");
            block.current = false;
          }
        }}
      >
        {children}
      </div>
      <div className="resultTrash">
        <Button
          size="icon-lg"
          variant={x.dismissed ? "secondary" : "destructive"}
          title={title}
          aria-label={title + " · " + x.title}
          onClick={hide}
        >
          {x.dismissed ? <Undo2 /> : <Trash2 />}
        </Button>
      </div>
    </div>
  );
}
function EventMeta({ x }: { x: Entry }) {
  const { brief, hint } = React.useMemo(
    () => eventFees(x.fees, db.exchange, x.countryCode),
    [x.fees, x.countryCode, db.exchange],
  );
  const mode = participation(authorModes(x).join(" и "));
  const pub = x.proceedings;
  const price = publicationPrice(pub, db.exchange, x.countryCode);
  const location = where(x);
  return (
    <small className="searchMeta">
      {forVisitors(x) && <span className="modeTag">{visitKind(x)}</span>}
      {audienceOf(x).length > 0 && (
        <span className="audienceLabel">{audienceOf(x).join(" · ")}</span>
      )}
      {location && (
        <span
          className="venueShort"
          title={[x.venue || x.place, x.host, x.attendance]
            .filter(Boolean)
            .join("\n")}
        >
          {location}
        </span>
      )}
      {mode && <span className="modeTag">{mode}</span>}
      {rankLabel(x) && (
        <span className="rankTag" title="По данным CCF DDL">
          {rankLabel(x)}
        </span>
      )}
      {(brief || price) && (
        <span
          className="feeShort"
          title={[pub?.price?.quote, hint].filter(Boolean).join("\n")}
        >
          {pub?.price ? "Публикация · " + price : brief || "В оргвзносе"}
        </span>
      )}
    </small>
  );
}
export function Rows({
  items,
  picked,
  dismissible = false,
  choose,
  empty = "Здесь пока пусто",
}: any) {
  const { open } = useUI();
  const [exposed, reveal] = useState("");
  return items.length ? (
    <div className="list">
      {items.map((x: Entry) => {
        const due = x.group === "events" ? submissionDate(x) : x.deadline;
        return (
          <ResultAction
            enabled={dismissible}
            key={x.id}
            x={x}
            active={!!x.dismissed || x.id === exposed}
            reveal={reveal}
          >
            <div
              className={"row entry " + (x.id === picked ? "picked" : "")}
              key={x.id}
            >
              <button
                className="plain grow min-w-0"
                onClick={() => (choose ? choose(x.id) : open(x.id))}
              >
                <span
                  title={
                    x.changed ? "Данные изменились" : x.read ? "" : "Новое"
                  }
                  className={"dot " + (x.read ? "read" : "")}
                />
                <span className="grow min-w-0">
                  <b
                    title={
                      x.group === "events"
                        ? [...new Set(Object.values(eventNames(x)))]
                            .filter(Boolean)
                            .join("\n")
                        : x.title
                    }
                  >
                    {shortTitle(displayTitle(x))}
                  </b>
                  {x.group === "events" ? (
                    <EventMeta x={x} />
                  ) : (
                    <small>
                      {[
                        x.group === "funds"
                          ? agency(x) === "Другие"
                            ? x.host
                            : agency(x)
                          : x.kind,
                        where(x),
                        x.attendance,
                        x.group === "funds" ? x.fees : x.hostShort || x.host,
                      ]
                        .map(concise)
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  )}
                  {choose && due && (
                    <small className={due < day() ? "closed" : ""}>
                      {due < day() ? "Приём закрыт" : "До " + listDate(due)}
                    </small>
                  )}
                </span>
                {!choose && (
                  <span className="date" title={x.indexing}>
                    <strong>
                      {x.application?.stage ||
                        listDate(x.start) ||
                        (x.group === "events"
                          ? ""
                          : x.group === "mobility" && !x.deadline
                            ? "Программа"
                            : x.kind)}
                    </strong>
                    {due && (
                      <small className={due < day() ? "closed" : ""}>
                        {due < day() ? "Приём закрыт" : "До " + listDate(due)}
                      </small>
                    )}
                    {eventCodes(x) && (
                      <small
                        className="indexCodes"
                        title={[x.indexing, x.xploreStatus, x.ieeeRole]
                          .filter(Boolean)
                          .join("\n")}
                      >
                        {eventCodes(x)}
                      </small>
                    )}
                  </span>
                )}
              </button>
              <button
                className={"plain " + (x.star ? "blue" : "")}
                title={x.star ? "Убрать из избранного" : "Сохранить"}
                onClick={() => change(x.id, { star: !x.star })}
              >
                <Bookmark fill={x.star ? "currentColor" : "none"} />
              </button>
            </div>
          </ResultAction>
        );
      })}
    </div>
  ) : (
    <Empty icon={Search} title={empty} />
  );
}
export function Manual({ close }: any) {
  const [x, set] = useState<any>({ group: "events" });
  const { open } = useUI();
  return (
    <Modal title="Добавить вручную" close={close}>
      <Field
        label="Раздел"
        options={Object.entries(sections)}
        value={x.group}
        on={(group) => set({ ...x, group })}
      />
      {Object.entries({
        title: "Название",
        place: "Город и площадка",
        host: "Организатор",
        source: "Ссылка на объявление",
        email: "Адрес для подачи",
      }).map(([k, l]) => (
        <Field
          key={k}
          label={l}
          value={x[k]}
          on={(v) => set({ ...x, [k]: v })}
        />
      ))}
      <div className="grid grid-cols-3 gap-2">
        {Object.entries({
          start: "Начало",
          end: "Окончание",
          deadline: "Приём до",
        }).map(([k, l]) => (
          <Field
            key={k}
            label={l}
            type="date"
            value={x[k]}
            on={(v) => set({ ...x, [k]: v })}
          />
        ))}
      </div>
      <button
        className="primary"
        disabled={
          !x.title?.trim() ||
          !!(x.source && !/^https?:\/\/\S+$/i.test(x.source)) ||
          !!(x.end && x.start && x.end < x.start)
        }
        onClick={() => {
          const uid = id();
          patch({
            entries: [
              { place: "", kind: "Вручную", ...x, id: uid, read: true },
              ...db.entries,
            ],
          });
          close();
          open(uid);
        }}
      >
        Добавить
      </button>
    </Modal>
  );
}
function ShareConference({ item }: { item: Entry }) {
  const { text, link } = conferenceCard(item, displayTitle(item));
  const id = React.useId(),
    panel = React.useRef<HTMLDivElement>(null),
    button = React.useRef<HTMLButtonElement>(null);
  const [note, setNote] = useState("");
  const native = ["darwin", "android"].includes(api.platform);
  React.useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        !e.shiftKey ||
        !(e.metaKey || e.ctrlKey) ||
        e.code !== "KeyS"
      )
        return;
      e.preventDefault();
      button.current?.click();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  async function act(copy: string | null) {
    try {
      if (copy === null) {
        await api.shareEvent(text);
        return;
      }
      await api.copyEvent(copy);
      setNote(copy === link ? "Ссылка скопирована" : "Карточка скопирована");
    } catch {
      setNote("Не удалось передать. Выделите текст и скопируйте вручную.");
    }
  }
  return (
    <>
      <button
        className="plain shareEvent"
        ref={button}
        aria-label="Поделиться конференцией"
        title={
          "Поделиться конференцией · " +
          (api.platform === "darwin" ? "⌘⇧S" : "Ctrl+Shift+S")
        }
        popoverTarget={id}
        onClick={() => setNote("")}
      >
        <Share />
      </button>
      <div popover="auto" id={id} ref={panel} className="shareCard">
        <div className="row">
          <strong className="grow">Поделиться конференцией</strong>
          <button
            className="plain"
            aria-label="Закрыть карточку отправки"
            onClick={() => panel.current?.hidePopover()}
          >
            <X />
          </button>
        </div>
        <div
          className="shareText"
          draggable
          onDragStart={(e) => e.dataTransfer.setData("text/plain", text)}
        >
          {text}
        </div>
        <div className="row flex-wrap">
          {native && (
            <button className="primary" onClick={() => act(null)}>
              <Share />
              Отправить…
            </button>
          )}
          <button onClick={() => act(text)}>
            <Copy />
            Копировать
          </button>
          {link && (
            <button
              title="Скопировать ссылку"
              aria-label="Скопировать ссылку"
              onClick={() => act(link)}
            >
              <Link2 />
            </button>
          )}
        </div>
        {note && <small role="status">{note}</small>}
      </div>
    </>
  );
}
function Decision({ x }: { x: Entry }) {
  const proof = verification(x);
  const prices = authorModes(x)
    .map((mode) => ({ mode, ...tariff(x, mode, db.exchange) }))
    .filter((p) => p.fee != null || p.publication != null);
  const rub = (n: number) => n.toLocaleString("ru-RU") + " ₽";
  return (
    <>
      {prices.length > 0 && (
        <details className="requirements">
          <summary>Стоимость по форматам</summary>
          {prices.map(({ mode, fee, publication }) => (
            <div key={mode} className="flex flex-wrap gap-2 py-1 text-sm">
              <b className="capitalize">{mode}</b>
              {fee != null && <span>Взнос {rub(fee)}</span>}
              {publication != null && (
                <span>
                  Публикация{" "}
                  {x.proceedings?.included ? "включена" : rub(publication)}
                </span>
              )}
              {fee != null && publication != null && (
                <b className="ml-auto">≈ {rub(fee + publication)}</b>
              )}
            </div>
          ))}
        </details>
      )}
      {x.source && (
        <details className="requirements">
          <summary>Проверка условий</summary>
          <div className="flex flex-col gap-2 mt-2">
            {proof.map(({ label, text }) => (
              <div key={label} className="text-sm">
                <b>{label}</b> · {text}
              </div>
            ))}
            <div className="row flex-wrap">
              <Link url={x.source}>Объявление</Link>
              {x.modeSource && x.modeSource !== x.source && (
                <Link url={x.modeSource}>Формат участия</Link>
              )}
              {x.references?.slice(0, 5).map((r) => (
                <Link key={r.url} url={r.url}>
                  {r.title || "Источник"}
                </Link>
              ))}
            </div>
          </div>
        </details>
      )}
    </>
  );
}
export function Detail({
  item: x,
  close,
  tripTab,
}: {
  item: Entry;
  close: () => void;
  tripTab?: boolean;
}) {
  const { run, busy, toast } = useUI();
  React.useEffect(() => {
    if (x.group !== "events" || !/^https?:\/\//i.test(x.source)) return;
    void checkEntry(x);
  }, [x.id, x.source]);
  const a = x.application,
    t = x.trip,
    fund = x.group === "funds";
  const [tab, select] = useState(tripTab && t ? "Поездка" : "Условия");
  const [participate, join] = useState(false);
  const [paper, setPaper] = useState("");
  const event = x.group === "events";
  const visit = event && forVisitors(x);
  const program = visit && x.references?.find((r) => r.title === "Программа");
  const focus = db.criteria.events?.focus || [];
  const topics = db.criteria.events?.manualTopics
    ? db.criteria.events.topics || []
    : allTags();
  const match =
    event && !visit
      ? affinity(
          x,
          topics,
          focus.filter((t) => topics.includes(t)),
        )
      : null;
  const requirements = [
    x.submission,
    x.languages,
    x.eligibility,
    x.requirements,
    x.terms,
    x.email,
  ].filter((v, i, arr) => v && arr.indexOf(v) === i);
  React.useEffect(() => {
    const pane = document.querySelector("dialog[open] .sheet");
    pane?.scrollTo(0, 0);
    pane?.parentElement?.scrollTo(0, 0);
  }, [tab, participate]);
  const allowed =
    event && !visit
      ? authorModes(x).map(
          (m) => ({ очно: "Очное", онлайн: "Онлайн", заочно: "Заочное" })[m],
        )
      : [];
  const pref = db.criteria.events?.participation;
  const preferred =
    allowed.find((mode) =>
      pref === "remote"
        ? mode !== "Очное"
        : mode === { очно: "Очное", онлайн: "Онлайн", заочно: "Заочное" }[pref],
    ) || allowed[0];
  const [p, set] = useState<any>({
    role: visit ? "Участник" : preferred === "Заочное" ? "Автор" : "Докладчик",
    format: visit ? "Очное" : preferred || "",
    org: db.orgs.find((o) => o.id === db.primary)?.name || "",
    calendar: true,
    trip: false,
  });
  const setA = (k, v) => change(x.id, { application: { ...a, [k]: v } });

  const dated = !!(
    x.deadline ||
    x.start ||
    x.abstractDue ||
    x.paperDue ||
    x.end
  );
  const proposal = () =>
    run(
      "grant",
      {
        конкурс: x.title,
        условия: x.terms,
        ссылка: x.source,
        работы: pubInput(),
        темы: allTags(),
      },
      (r) => change(x.id, { proposal: r }),
    );
  function scheduleTrip() {
    change(x.id, {
      trip: {
        from: db.profile.city || "",
        to: x.city || x.place,
        location: x.location,
        depart: x.start,
        back: x.end || x.start,
        expenses: {},
      },
    });
    select("Поездка");
  }
  return (
    <Modal
      title={x.group === "events" ? shortTitle(displayTitle(x)) : x.title}
      action={event && <ShareConference item={x} />}
      close={close}
      wide
    >
      {(a || t) && !participate && (
        <div className="segments">
          {["Условия", ...(a ? ["Заявка"] : []), ...(t ? ["Поездка"] : [])].map(
            (v) => (
              <button
                key={v}
                className={tab === v ? "on" : ""}
                onClick={() => select(v)}
              >
                {v}
              </button>
            ),
          )}
        </div>
      )}
      {tab === "Условия" && (
        <>
          {!participate && (
            <>
              {visit && x.theme && (
                <p className="text-sm">{x.theme.slice(0, 260)}</p>
              )}
              <Facts
                x={
                  visit
                    ? {
                        ...x,
                        theme: "",
                        references: x.references?.filter((r) => r !== program),
                      }
                    : x
                }
              />
              {event && !visit && <Decision x={x} />}
              {match?.hits.length > 0 && (
                <div className="matchLine">
                  <span>Совпадение</span>
                  {match.hits.slice(0, 3).map((t) => (
                    <Badge key={t} variant="secondary">
                      {t}
                    </Badge>
                  ))}
                </div>
              )}
              {event && x.submission && <strong>{x.submission}</strong>}
              <div className="row flex-wrap">
                <Link url={x.source}>
                  {visit ? "Сайт мероприятия" : "Первоисточник"}
                </Link>
                {program && <Link url={program.url}>Программа</Link>}
                {x.place && (
                  <Link
                    url={
                      "https://maps.apple.com/?q=" + encodeURIComponent(x.place)
                    }
                  >
                    На карте
                  </Link>
                )}
                <Link url={x.apply}>
                  {visit ? "Регистрация" : "Форма подачи"}
                </Link>
                <button
                  className="plain ml-auto"
                  onClick={() => change(x.id, { star: !x.star })}
                >
                  <Bookmark />
                  {x.star ? "Из избранного" : "В избранное"}
                </button>
              </div>
              <div className="row flex-wrap decisionBar">
                {(!visit || a) && (
                  <Button onClick={() => (a ? select("Заявка") : join(true))}>
                    {a ? "Моя заявка" : "Подготовить заявку"}
                    <ArrowRight data-icon="inline-end" />
                  </Button>
                )}
                {dated && (
                  <button
                    onClick={() => change(x.id, { calendar: !x.calendar })}
                  >
                    <CalendarPlus />
                    {x.calendar ? "Убрать из календаря" : "В календарь"}
                  </button>
                )}
                {fund ? (
                  <button disabled={busy} onClick={proposal}>
                    <Sparkles />
                    Подобрать тему
                  </button>
                ) : (
                  !t &&
                  (!event ||
                    visit ||
                    !allowed.length ||
                    allowed.includes("Очное")) &&
                  !/Заочное|Онлайн/.test(a?.role || "") && (
                    <button onClick={scheduleTrip}>
                      <Plane />
                      Спланировать поездку
                    </button>
                  )
                )}
                <button
                  title="Удалить запись"
                  className="plain ml-auto"
                  onClick={() => {
                    if (
                      confirm("Удалить запись вместе с заявкой и поездкой?")
                    ) {
                      patch({
                        entries: db.entries.filter((e) => e.id !== x.id),
                      });
                      close();
                    }
                  }}
                >
                  <Trash2 />
                </button>
              </div>

              <Reply data={x.proposal} />
            </>
          )}
          {participate && (
            <div className="stack">
              <div className="row">
                <Button variant="ghost" onClick={() => join(false)}>
                  ‹ Назад
                </Button>
                <h3>Подготовка заявки</h3>
              </div>
              {event && !visit && (
                <ApplicationGuide x={x} lines={requirements} />
              )}
              {!fund && (
                <div className="grid grid-cols-2 gap-2">
                  <Field
                    label="Категория"
                    options={
                      visit
                        ? ["Участник", "Слушатель", "Экспонент"]
                        : p.format === "Заочное"
                          ? ["Автор"]
                          : ["Докладчик", "Слушатель", "Участник"]
                    }
                    value={p.role}
                    on={(role) => set({ ...p, role })}
                  />
                  <Field
                    label="Участие"
                    options={
                      visit
                        ? ["Очное", "Онлайн"]
                        : allowed.length
                          ? allowed
                          : [
                              ["", "Уточнить формат"],
                              "Очное",
                              "Онлайн",
                              "Заочное",
                            ]
                    }
                    value={p.format}
                    on={(format) =>
                      set({
                        ...p,
                        format,
                        role:
                          format === "Заочное"
                            ? "Автор"
                            : p.role === "Автор"
                              ? "Докладчик"
                              : p.role,
                        trip: format === "Очное" && p.trip,
                      })
                    }
                  />
                </div>
              )}
              <Field
                label="Организация"
                list="orgs"
                value={p.org}
                on={(org) => set({ ...p, org })}
              />
              <datalist id="orgs">
                {db.orgs.map((o) => (
                  <option key={o.id}>{o.name}</option>
                ))}
              </datalist>
              {dated && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={p.calendar}
                    onChange={() => set({ ...p, calendar: !p.calendar })}
                  />
                  Добавить сроки в календарь
                </label>
              )}
              {!fund && !t && p.format === "Очное" && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={p.trip}
                    onChange={() => set({ ...p, trip: !p.trip })}
                  />
                  Создать план поездки
                </label>
              )}
              <button
                className="primary"
                onClick={() => {
                  change(x.id, {
                    application: {
                      org: p.org,
                      stage: stages[0],
                      author: db.profile.name || "",
                      role: fund
                        ? "Заявитель"
                        : [p.role, p.format].filter(Boolean).join(" · "),
                    },
                    calendar: x.calendar || (dated && p.calendar),
                  });
                  join(false);
                  if (p.trip && p.format === "Очное") scheduleTrip();
                  else select("Заявка");
                }}
              >
                Создать черновик
              </button>
            </div>
          )}
        </>
      )}
      {tab === "Заявка" && a && (
        <>
          {event && <ApplicationGuide x={x} lines={requirements} />}
          {event && !a.role?.includes("Слушатель") && db.papers.length > 0 && (
            <FieldGroup>
              <GroupField>
                <FieldTitle>Основа доклада</FieldTitle>
                <Field
                  label="Публикация"
                  options={[
                    ["", "По работам из профиля"],
                    ...db.papers.map((v, i) => [String(i), v]),
                  ]}
                  value={paper}
                  on={setPaper}
                />
                <Button
                  variant="outline"
                  disabled={!!busy}
                  onClick={() =>
                    run(
                      "talk",
                      {
                        title: x.title,
                        conditions: [x.theme, ...requirements]
                          .join(" ")
                          .slice(0, 2300),
                        papers:
                          paper === ""
                            ? pubInput().slice(0, 20)
                            : [{ n: 1, title: db.papers[Number(paper)] }],
                      },
                      (r) => change(x.id, { proposal: r }),
                    )
                  }
                >
                  <Sparkles data-icon="inline-start" />
                  Предложить темы доклада
                </Button>
                <Reply data={x.proposal} />
              </GroupField>
            </FieldGroup>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={a.role}
              value={a.author}
              on={(v) => setA("author", v)}
            />
            <Field
              label="Организация"
              value={a.org}
              on={(v) => setA("org", v)}
            />
          </div>
          {!a.role?.includes("Слушатель") && (
            <>
              <Field
                label={fund ? "Тема проекта" : "Название выступления"}
                value={a.subject}
                on={(v) => setA("subject", v)}
              />
              <Field
                area
                rows={6}
                label={fund ? "Концепция" : "Аннотация"}
                value={a.body}
                on={(v) => setA("body", v)}
              />
              {event && (
                <small>
                  Слов в аннотации ·{" "}
                  {a.body?.trim().split(/\s+/).filter(Boolean).length || 0}
                </small>
              )}
            </>
          )}
          <Field
            label="Статус · меняется вручную"
            options={stages}
            value={a.stage}
            on={(v) => setA("stage", v)}
          />
          <div className="row">
            <Link url={x.apply || x.source}>К организатору</Link>
            {x.email && (
              <button
                onClick={() =>
                  api.mail({
                    email: x.email,
                    subject: a.subject || x.title,
                    body: [a.author, a.org, a.role, a.body].join("\n"),
                  })
                }
              >
                Подготовить письмо
              </button>
            )}
            <button
              onClick={() =>
                api.export({
                  text: [
                    x.title,
                    a.author,
                    a.org,
                    a.role,
                    a.subject,
                    a.body,
                  ].join("\n"),
                  ext: "txt",
                })
              }
            >
              Сохранить текст…
            </button>
          </div>
        </>
      )}
      {tab === "Поездка" && t && <TripEditor x={x} />}
    </Modal>
  );
}

function ApplicationGuide({ x, lines }) {
  const due = x.abstractDue || x.deadline || x.paperDue;
  return (
    <section className="guide">
      <strong>
        {due
          ? (x.abstractDue
              ? "Аннотация"
              : x.paperDue === due
                ? "Статья"
                : "Заявка") +
            " до " +
            pretty(due)
          : "Условия подачи"}
      </strong>
      {lines.slice(0, 2).map((s) => (
        <p key={s}>{s}</p>
      ))}
      {lines.length > 2 && (
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="ghost">
              Все условия
              <ChevronDown data-icon="inline-end" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            {lines.slice(2).map((s) => (
              <p key={s}>{s}</p>
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}
      <Link
        url={
          x.references?.find((r) =>
            /participation|подaча|письмо|требован/i.test(r.title),
          )?.url || x.source
        }
      >
        Условия организатора
      </Link>
    </section>
  );
}
const legName = { out: "Туда", back: "Обратно", hotel: "Проживание" };
function vehicle(o) {
  const Icon =
    o.category === "Поезд"
      ? TrainFront
      : o.category === "Отель"
        ? Hotel
        : Plane;
  return <Icon className="travelIcon" aria-label={o.category} />;
}
function cost(n, currency = "RUB") {
  return (
    n.toLocaleString("ru-RU", { maximumFractionDigits: 2 }) +
    (currency === "RUB" ? " ₽" : " " + currency)
  );
}
function Price({ o }) {
  const hint = [o.quote || o.provider, o.priceDate && pretty(o.priceDate)]
    .filter(Boolean)
    .join(" · ");
  return (
    <span
      className={
        "fare" + (!o.amount ? " unpriced" : o.estimate ? " estimate" : "")
      }
      title={hint}
    >
      {o.stale
        ? "Перепроверить"
        : o.amount
          ? (o.estimate ? "≈ " : "от ") + cost(o.amount, o.currency)
          : "Цена неизвестна"}
      {o.original && (
        <small className="sourcePrice">
          {cost(o.original, o.originalCurrency)}
        </small>
      )}
    </span>
  );
}
function Ticket({ o }) {
  return (
    <Link url={o.booking || o.url}>
      {o.leg === "hotel"
        ? o.estimate || o.stale
          ? "Проверить"
          : "Номер"
        : o.booking
          ? o.category === "Поезд"
            ? o.estimate
              ? "Проверить"
              : "Места"
            : "Рейс"
          : o.amount && !o.estimate
            ? "Тариф"
            : "Расписание"}
    </Link>
  );
}
function TransferDetails({ o }) {
  const [expanded, setExpanded] = useState(false);
  const id = React.useId();
  const toggle = React.useRef<HTMLButtonElement>(null);
  function close() {
    setExpanded(false);
    const button = toggle.current;
    button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function handleKey(event: React.KeyboardEvent) {
    if (expanded && event.key === "Escape") {
      event.stopPropagation();
      event.preventDefault();
      close();
    }
  }
  const n = o.parts.length;
  const label =
    n === 2 ? "Два участка" : n + (n < 5 ? " участка" : " участков");
  const priced = o.parts.filter((p) => p.amount);
  return (
    <>
      <button
        ref={toggle}
        type="button"
        className="plain transferDetails"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
        onKeyDown={handleKey}
      >
        {expanded ? "Свернуть" : label}
        <ChevronDown />
      </button>
      <div
        id={id}
        hidden={!expanded}
        className="transferPanel"
        onKeyDown={handleKey}
      >
        {expanded && (
          <>
            {o.parts.map((p, i) => (
              <React.Fragment key={i}>
                {i > 0 && (
                  <div className="stopover">
                    <Clock3 />
                    {o.waits?.[i - 1]?.city || o.via} ·{" "}
                    {o.waits?.[i - 1]?.wait || o.wait}
                    {(o.waits?.[i - 1]?.change ?? true) &&
                      (p.category === "Поезд" ||
                      o.parts[i - 1].category === "Поезд"
                        ? " · Вокзал и аэропорт"
                        : " · Смена аэропорта")}
                  </div>
                )}
                <div className="transferLeg">
                  {vehicle(p)}
                  <div className="legTime">
                    <b>{p.times?.split(" · ")[0]}</b>
                    <small>
                      {p.arrival
                        ? tripDates({
                            depart: p.date,
                            back: p.arrival.slice(0, 10),
                          })
                        : pretty(p.date)}
                    </small>
                  </div>
                  <div className="legStations">
                    {p.detail}
                    <small>
                      {[p.number, p.duration].filter(Boolean).join(" · ")}
                    </small>
                    {p.estimate && p.priceUrl && (
                      <small className="legEstimate" title={p.quote}>
                        <Link url={p.priceUrl}>
                          {p.priceSource ||
                            (p.category === "Поезд"
                              ? "UFS.Travel"
                              : "Авиасейлс")}
                        </Link>{" "}
                        · ориентир на {pretty(p.priceDate)}
                      </small>
                    )}
                  </div>
                  <Carriers row={p} />
                  {p.amount ? <Price o={p} /> : <small>Нет цены</small>}
                  <Ticket o={p} />
                </div>
              </React.Fragment>
            ))}

            <div className="transferEnd">
              <div>
                {!o.amount && priced.length > 0 && (
                  <small>
                    Цена за {priced.length} из {n} участков ·{" "}
                    {priced.some((p) => p.estimate) ? "≈ " : "от "}
                    {cost(priced.reduce((sum, p) => sum + p.amount, 0))}
                  </small>
                )}
                {o.parts.some((p) => p.category === "Поезд") && (
                  <small>
                    Переезд между вокзалом и аэропортом оплачивается отдельно.
                  </small>
                )}
              </div>
              <button type="button" className="plain foldTrip" onClick={close}>
                Свернуть
                <ChevronDown />
              </button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
function coachLabel(o, c) {
  const option = withCoach(o, [], c);
  if (option.amount)
    return c + " · " + (option.estimate ? "≈ " : "от ") + cost(option.amount);
  const rail = option.parts.find((p) => p.category === "Поезд");
  return c + " · поезд " + (rail.estimate ? "≈ " : "от ") + cost(rail.amount);
}
let rateTask: Promise<any> | undefined;
let lastMissingCheck = "";
export function useRates(required: boolean, currencies = "") {
  React.useEffect(() => {
    if (!required) return;
    function refresh() {
      const today = day();
      if (rateTask || document.hidden) return;
      const key = today + ":" + currencies;
      if (db.exchange?.checked === today && db.exchange.date <= today) {
        const missing =
          currencies &&
          currencies.split(",").some((c) => !db.exchange?.rates[c]);
        if (!missing || lastMissingCheck === key) return;
      }
      rateTask = api
        .exchange()
        .then((fx) => {
          lastMissingCheck = key;
          patch({ exchange: { ...fx, checked: today } });
        })
        .catch(() => {})
        .finally(() => {
          rateTask = undefined;
        });
    }
    refresh();
    const timer = setInterval(refresh, 15 * 60 * 1000);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [required, currencies]);
  return db.exchange;
}
function tripCity(raw = "") {
  return raw
    .split(/[,;·\n]/)[0]
    .trim()
    .replace(/^г\.\s*/i, "");
}
function tripDates(t) {
  if (!t.depart || !t.back || t.back < t.depart)
    return [pretty(t.depart), pretty(t.back)].filter(Boolean).join(" – ");
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatRange(
    new Date(t.depart + "T12:00:00"),
    new Date(t.back + "T12:00:00"),
  );
}
function TripEditor({
  x,
  standalone = false,
}: {
  x: Entry;
  standalone?: boolean;
}) {
  const { busy, run, toast, routes, queuedTrip, open } = useUI(),
    t = x.trip;
  const loading = routes.includes(x.id);
  const setT = (k, v) =>
    change(x.id, {
      trip: {
        ...t,
        ...(k === "depart" || k === "back" ? { checkIn: undefined } : {}),
        [k]: v,
      },
    });
  const fields = params(t),
    key = JSON.stringify(fields);
  const plan = matchingPlan(t.plan, key);
  const checkIn = checkInDate(t);
  const nights = (Date.parse(t.back) - Date.parse(checkIn)) / 86400000;
  const validStay = fields.hotel && nights > 0 && checkIn >= day();
  const [checkingStays, setCheckingStays] = useState(false);
  async function findStays() {
    if (!validStay || checkingStays || loading || !fields.to?.trim()) return;
    setCheckingStays(true);
    try {
      const rows = await api.refreshTrip({
        to: fields.to,
        from: "",
        hotel: true,
        train: false,
        plane: false,
        depart: checkIn,
        back: t.back,
        location: t.location,
      });
      const latest = db.entries.find((y) => y.id === x.id)?.trip;
      if (!latest || JSON.stringify(params(latest)) !== key) return;
      const previous = matchingPlan(latest.plan, key);
      const stayPlan = updatePlan(
        previous
          ? {
              ...previous,
              options: previous.options.filter((o) => o.leg === "hotel"),
            }
          : null,
        key,
        rows.filter((o) => o.leg === "hotel"),
      );
      const next = {
        ...stayPlan,
        checked: previous?.checked,
        stayChecked: stayPlan.checked,
        options: [
          ...(previous?.options || []).filter((o) => o.leg !== "hotel"),
          ...stayPlan.options,
        ],
      };
      change(x.id, { trip: { ...latest, plan: next } });
    } catch {
      toast("Не удалось обновить отели. Проверьте город и подключение.");
    } finally {
      setCheckingStays(false);
    }
  }
  const filterId = React.useId(),
    filters = React.useRef<HTMLDivElement>(null),
    toggle = React.useRef<HTMLButtonElement>(null);
  const [unfold, setUnfold] = useState("");
  const classes: string[] = fields.train ? t.classes || [] : [];
  const foreign = plan?.options?.some(
    (o) => !o.stale && o.currency && o.currency !== "RUB" && o.amount,
  );
  const fx = useRates(!!foreign);
  const [source, pickSource] = useState("");
  const [clock, setClock] = useState(() => Date.now());
  React.useEffect(() => {
    if (!fields.hotel || !plan) return;
    const interval = setInterval(() => setClock(Date.now()), 60000);
    return () => clearInterval(interval);
  }, [fields.hotel, plan?.checked]);
  const options = (plan?.options || [])
    .map((o) =>
      o.leg === "hotel" &&
      clock - Date.parse(o.checkedAt || plan.checked) > 3600000
        ? { ...o, stale: true }
        : o,
    )
    .map((o) => withCoach(o, classes, plan.coaches?.[o.id]))
    .filter(Boolean)
    .map((o) => inRub(o, fx));
  const selected = (o) =>
    plan?.selected?.[o.leg] === o.id &&
    (!plan.coaches?.[o.id] || plan.coaches[o.id] === o.coach);
  const hiddenSelection = Object.keys(plan?.selected || {}).some(
    (k) => !options.some((o) => o.leg === k && selected(o)),
  );
  function position() {
    const a = toggle.current?.getBoundingClientRect(),
      f = filters.current;
    if (!a || !f) return;
    const top = Math.max(8, Math.min(a.bottom + 6, window.innerHeight - 310));
    f.style.left =
      Math.max(8, Math.min(a.left, window.innerWidth - 636)) + "px";
    f.style.top = top + "px";
    f.style.maxHeight = window.innerHeight - top - 10 + "px";
  }
  React.useEffect(() => {
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, []);
  const legs = [
    ...(fields.train || fields.plane ? ["out", "back"] : []),
    ...(validStay ? ["hotel"] : []),
  ];
  const [active, pick] = useState("out"),
    [review, setReview] = useState(false);
  const tabs = fields.hotel && !validStay ? [...legs, "hotel"] : legs;
  const leg = tabs.includes(active) ? active : tabs[0];
  const stayChecked =
    !plan?.stayPending && validStay && (plan?.stayChecked || plan?.checked);
  const checkedAt = leg === "hotel" ? stayChecked : plan?.checked;
  const [modes, chooseMode] = useState<Record<string, string>>({});
  const [pickedDate, setPickedDate] = useState("");
  const earlier = (o) =>
    o.leg === "out" && o.date < t.depart && o.arrival?.slice(0, 10) < x.start;
  const early = options.some((o) => earlier(o) && !o.stale);
  const original = options.some((o) => o.leg === "out" && !earlier(o));
  const showEarly = early && (!original || pickedDate !== "original");
  const listed = options.filter(
    (o) => o.leg !== "out" || !early || earlier(o) === showEarly,
  );
  const stays = listed.filter((o) => o.leg === "hotel");
  const services = Array.from(
    new Set<string>(stays.map((o) => o.provider).filter(Boolean)),
  );
  const staySource = services.includes(source) ? source : "";
  const categories = ["Пересадка", "Самолёт", "Поезд", "Отель"].filter((c) =>
    listed.some((o) => o.leg === leg && o.category === c),
  );
  const visibleMode = categories.includes(modes[leg])
    ? modes[leg]
    : listed.find((o) => o.leg === leg && selected(o))?.category ||
      categories[0];
  const expired = !!t.back && t.back < day();
  const chosen = legs
    .map((l) => options.find((o) => o.leg === l && selected(o)))
    .filter(Boolean);
  const costed = chosen.filter((o) => o.amount && !o.stale);
  const rates = forVisitors(x) ? {} : tariff(x, "очно", db.exchange);
  const budget = { ...t.expenses };
  for (const [k, v] of Object.entries({
    Взнос: rates.fee,
    Публикация: rates.publication,
  })) {
    if (budget[k] == null && v != null) budget[k] = String(v);
  }
  for (const [name, hotel] of [
    ["Проезд", false],
    ["Проживание", true],
  ] as const) {
    const pick = costed.filter((o) => (o.leg === "hotel") === hotel);
    if (
      budget[name] == null &&
      pick.length &&
      pick.every((o) => !o.currency || o.currency === "RUB")
    )
      budget[name] = String(pick.reduce((s, o) => s + Number(o.amount), 0));
  }
  const estimate = costed.some((o) => o.estimate);

  const outbound = chosen.find((o) => o.leg === "out"),
    inbound = chosen.find((o) => o.leg === "back");
  const conflict =
    Date.parse(outbound?.arrival) >= Date.parse(inbound?.departure);
  const automaticHub = rostov(t.from) || rostov(t.to);
  const transfer = mixedRoute(t);
  const via = t.via?.trim() || (automaticHub ? "Авто" : "");
  const check = nextCheck(t);
  const invalid =
    (fields.plane || fields.train) && !t.from?.trim()
      ? "Укажите город отправления"
      : !t.to?.trim()
        ? "Укажите город назначения"
        : transfer && !via
          ? "Укажите город пересадки"
          : !t.depart
            ? "Выберите дату выезда"
            : !t.back
              ? "Выберите дату возвращения"
              : t.back < t.depart
                ? "Возвращение должно быть не раньше выезда"
                : !legs.length
                  ? fields.hotel
                    ? "Для отеля нужна хотя бы одна ночь"
                    : "Выберите транспорт или отель"
                  : "";
  React.useEffect(() => {
    if (api.platform !== "android" || !invalid) return;
    const id = requestAnimationFrame(() => {
      if (
        filters.current?.isConnected &&
        !filters.current.matches(":popover-open")
      )
        filters.current.showPopover();
    });
    return () => cancelAnimationFrame(id);
  }, []);
  function search(assistant = false) {
    if (loading || checkingStays) return;
    if (invalid || expired) {
      if (!filters.current?.matches(":popover-open"))
        filters.current?.showPopover();
      return;
    }
    run(
      "trip",
      {
        ...fields,
        ...(!assistant && !t.fixedDeparture && x.start
          ? { arriveBefore: x.start }
          : {}),
        assistant,
        ...(assistant && classes.length ? { classes } : {}),
      },
      (r) => {
        const latest = db.entries.find((y) => y.id === x.id)?.trip;
        if (!latest || JSON.stringify(params(latest)) !== key) return;
        const old = matchingPlan(latest.plan, key);
        const rows = r.options || [];
        if (!assistant) setPickedDate("");
        if (!rows.length && old?.options.length && !assistant) {
          change(x.id, {
            trip: {
              ...latest,
              plan: {
                ...old,
                options: old.options.map((o) =>
                  o.leg === "hotel" ? { ...o, stale: true } : o,
                ),
              },
            },
          });
          return toast("Цены не обновились. Сохранили предыдущий подбор");
        }
        const next = updatePlan(old, key, rows, assistant);
        change(x.id, { trip: { ...latest, plan: next } });
        if (assistant)
          toast(
            rows.length
              ? "Предложений с ценой · " + rows.length
              : "Дополнительных тарифов на эти даты нет",
          );
        if (rows.length && !old && leg !== "hotel") pick(rows[0].leg);
      },
      x.id,
    );
  }
  React.useEffect(() => {
    function keys(e) {
      if (!(e.metaKey || e.ctrlKey) || e.repeat) return;
      const modal = document.querySelector("dialog[open]");
      if (modal && !modal.contains(filters.current)) return;
      if (e.shiftKey && e.code === "KeyF") {
        e.preventDefault();
        toggle.current?.click();
        return;
      }
      if (e.code !== "Enter") return;
      filters.current?.hidePopover();
      e.preventDefault();
      if (e.shiftKey && chosen.length) setReview((v) => !v);
      else if (!e.shiftKey) search();
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  function select(o, coach = o.coach) {
    setT("plan", {
      ...plan,
      coaches: { ...plan.coaches, [o.id]: coach },
      selected: { ...plan.selected, [leg]: o.id },
    });
  }
  const totals = new Map<string, number>();
  for (const o of costed) {
    const currency = o.currency || "RUB";
    totals.set(currency, (totals.get(currency) || 0) + o.amount);
  }
  const sum = [...totals]
    .map(([currency, value]) => cost(value, currency))
    .join(" + ");
  const airFirst = t.airFirst ?? (!rostov(t.from) && rostov(t.to));
  const aiName =
    db.settings.engine === "qwen"
      ? "Qwen"
      : db.settings.engine === "codex"
        ? "ChatGPT"
        : "ИИ";
  return (
    <>
      <div
        popover="auto"
        id={filterId}
        className="searchFilters tripFilters"
        ref={filters}
        onBeforeToggle={position}
      >
        {(invalid || expired) && (
          <strong className="routeHint">
            {invalid || "Поездка завершена. Для нового поиска измените даты."}
          </strong>
        )}
        <div className="tripFields">
          {Object.entries({
            from: "Откуда",
            to: "Куда",
            depart: "Выезд",
            back: "Возвращение",
          }).map(([k, l]) => (
            <Field
              key={k}
              label={l}
              type={["depart", "back"].includes(k) ? "date" : "text"}
              value={t[k]}
              on={(v) => setT(k, v)}
            />
          ))}
        </div>
        {fields.hotel && !validStay && (
          <Field
            type="date"
            label="Заезд в отель"
            min={day()}
            value={checkIn}
            on={(v) => setT("checkIn", v || undefined)}
          />
        )}
        {fields.hotel && (
          <Field
            label="Координаты площадки для поиска рядом"
            placeholder="Широта, долгота"
            value={t.location}
            aria-invalid={!!t.location && !point(t.location)}
            on={(v) => setT("location", v)}
          />
        )}
        <FieldSet className="row flex-wrap tripChecks">
          <FieldLegend className="sr-only">Транспорт и проживание</FieldLegend>
          {x.start && (fields.train || fields.plane) && (
            <label className="check">
              <input
                type="checkbox"
                checked={!t.fixedDeparture}
                onChange={(e) => setT("fixedDeparture", !e.target.checked)}
              />
              Приехать заранее
            </label>
          )}
          {Object.entries({
            plane: "Самолёт",
            train: "Поезд",
            hotel: "Отель",
            bag: "С багажом",
            direct: "Без пересадок",
            mixed: "Поезд + самолёт",
          }).map(([k, l]) => (
            <label key={k} className="check">
              <input
                type="checkbox"
                checked={k === "mixed" ? transfer : fields[k]}
                disabled={
                  (k === "mixed" &&
                    (fields.direct || !fields.train || !fields.plane)) ||
                  (k === "bag" && !fields.plane) ||
                  (k === "direct" && !fields.plane && !fields.train)
                }
                onChange={(e) => setT(k, e.target.checked)}
              />
              {l}
            </label>
          ))}
          {transfer && (
            <div className="via">
              <ArrowRightLeft />
              <input
                list={filterId + "-via"}
                aria-label="Город пересадки"
                placeholder={automaticHub ? "Автовыбор" : "Город пересадки"}
                value={t.via || ""}
                onChange={(e) => setT("via", e.target.value)}
              />
              <datalist id={filterId + "-via"}>
                {[
                  "Краснодар",
                  "Сочи",
                  "Москва",
                  "Казань",
                  "Санкт-Петербург",
                  "Екатеринбург",
                  "Самара",
                  "Новосибирск",
                  "Уфа",
                  "Волгоград",
                ]
                  .filter(
                    (v) =>
                      ![t.to, t.from].some((c) =>
                        c?.toLowerCase().includes(v.toLowerCase()),
                      ),
                  )
                  .map((v) => (
                    <option key={v} value={v} />
                  ))}
              </datalist>
              {via && (
                <button
                  className="plain"
                  title="Поменять порядок транспорта на пути туда"
                  onClick={() => setT("airFirst", !airFirst)}
                >
                  {airFirst ? (
                    <>
                      <Plane />→<TrainFront />
                    </>
                  ) : (
                    <>
                      <TrainFront />→<Plane />
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </FieldSet>
        {fields.train && (
          <div
            className="row flex-wrap cabinFilter"
            role="group"
            aria-label="Тип вагона"
          >
            <TrainFront />
            <span>Вагон</span>
            {["Все", ...cabins].map((c, i) => (
              <button
                key={c}
                aria-pressed={i === 0 ? !classes.length : classes.includes(c)}
                onClick={() =>
                  setT(
                    "classes",
                    i === 0
                      ? []
                      : classes.includes(c)
                        ? classes.filter((v) => v !== c)
                        : [...classes, c],
                  )
                }
              >
                {c}
              </button>
            ))}
          </div>
        )}
        {plan && (
          <>
            {" "}
            <div className="checkPrices row flex-wrap">
              <label
                className="check"
                title="Проверка за 60, 30, 14, 7 и 2 дня до выезда, когда SciQuest открыт. Без ИИ."
              >
                <input
                  type="checkbox"
                  checked={!!t.watch}
                  onChange={(e) => setT("watch", e.target.checked)}
                />
                Следить за ценами
              </label>
              {check && (
                <small>
                  {check <= day()
                    ? "Проверка при работе приложения"
                    : "Обновление " + pretty(check)}
                </small>
              )}
            </div>
          </>
        )}
        <div className="row">
          <button
            className="primary ml-auto"
            popoverTarget={filterId}
            popoverTargetAction="hide"
          >
            Готово
          </button>
        </div>
      </div>
      {!standalone && (
        <div className="tripJourney" title={t.to}>
          <Route />
          <strong>
            {[tripCity(t.from), tripCity(t.to)].filter(Boolean).join(" → ") ||
              "Маршрут"}
          </strong>
        </div>
      )}
      <div className="row flex-wrap tripActions">
        <button
          popoverTarget={filterId}
          ref={toggle}
          aria-label="Фильтры поездки"
          title="Фильтры поездки (⌘⇧F)"
        >
          <SlidersHorizontal />
          {expired ? "Изменить даты" : invalid ? "Указать маршрут" : "Фильтры"}
          {classes.length ? " · " + classes.length : ""}
        </button>
        {standalone && (
          <button
            className="plain eventShortcut"
            title={displayTitle(x)}
            onClick={() => open(x.id)}
          >
            О мероприятии <ChevronRight />
          </button>
        )}
        <small className="grow">
          {[!standalone && tripDates(t), classes.join(", ")]
            .filter(Boolean)
            .join(" · ")}
        </small>
        {expired ? (
          <span className="expiredTrip" role="status">
            Поездка завершена · {pretty(t.back)}
          </span>
        ) : (
          <button
            className="primary"
            disabled={loading || checkingStays}
            onClick={() => search()}
            aria-label={
              plan && !loading && !invalid
                ? "Обновить цены и маршрут"
                : undefined
            }
            title="Проверить расписание и цены (⌘↩)"
          >
            {plan ? <RefreshCw /> : <Search />}
            {loading
              ? "Ищу билеты и отели…"
              : invalid ||
                (plan ? "Обновить цены" : "Подобрать маршрут и отели")}
          </button>
        )}
        {!expired && plan && db.settings.engine && (
          <button
            disabled={loading || (!!busy && busy !== "Поиск объявлений")}
            onClick={() => search(true)}
            title="Дополнительный поиск в интернете на даты поездки. Нужны цена в рублях и ссылка на предложение."
          >
            <Sparkles />
            {queuedTrip === x.id
              ? "Убрать из очереди"
              : busy === "Поиск объявлений"
                ? "Цены через " + aiName + " после поиска"
                : "Тарифы · " + aiName}
          </button>
        )}
        {plan?.ai && (
          <small
            role="status"
            title={new Date(plan.ai.checked).toLocaleString("ru-RU")}
          >
            {plan.ai.count
              ? "С ценой · " + plan.ai.count
              : "Других цен не найдено"}
          </small>
        )}
      </div>
      {queuedTrip === x.id && (
        <small role="status">
          Подбор цен начнётся после поиска конференций. Можно остановить поиск
          сверху.
        </small>
      )}
      {((!expired && (plan || fields.hotel)) || !!plan?.options?.length) && (
        <div className="tripOffers">
          <div className="row flex-wrap">
            <div className="segments">
              {tabs.map((l) => (
                <button
                  className={leg === l ? "on" : ""}
                  key={l}
                  onClick={() => pick(l)}
                >
                  {legName[l]}
                  {(l === "hotel" ? stayChecked : plan?.checked)
                    ? " · " + listed.filter((o) => o.leg === l).length
                    : ""}
                </button>
              ))}
            </div>
            {checkedAt && (
              <small className="ml-auto">
                Проверено{" "}
                {new Date(checkedAt).toLocaleString("ru-RU", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </small>
            )}
          </div>
          {leg === "hotel" && !expired && (
            <div className="row flex-wrap stayDates">
              <Field
                label="Заезд"
                min={day()}
                type="date"
                value={checkIn}
                on={(v) => setT("checkIn", v || undefined)}
              />
              <div className="grow">
                <small>Выезд из отеля</small>
                <div>{pretty(t.back) || "Дата возвращения"}</div>
              </div>
              <button
                disabled={
                  !validStay || !fields.to?.trim() || loading || checkingStays
                }
                onClick={findStays}
              >
                <Hotel />
                {checkingStays
                  ? "Ищу отели…"
                  : stays.length
                    ? "Обновить отели"
                    : "Найти отели"}
              </button>
            </div>
          )}
          {foreign && (
            <small className="exchangeDate">
              {options.some((o) => o.original) && (
                <>
                  Курс ЦБ РФ на {pretty(fx?.date || "")}
                  {fx?.checked !== day() ? " · сохранённый" : ""}
                </>
              )}
              {options.some(
                (o) =>
                  o.currency && o.currency !== "RUB" && o.amount && !o.stale,
              ) &&
                (options.some((o) => o.original)
                  ? " · Для части цен курс недоступен"
                  : "Курс ЦБ РФ недоступен")}
            </small>
          )}
          {hiddenSelection && (
            <small role="status">
              Выбранный вагон недоступен или скрыт фильтром. Проверьте выбор.
            </small>
          )}
          {chosen.length > 0 && (
            <section className="tripReview">
              <div className="row flex-wrap">
                <div className="tripTotal grow">
                  {costed.length
                    ? (costed.length === legs.length
                        ? "Поездка"
                        : "С ценой " + costed.length + " из " + legs.length) +
                      " · " +
                      (estimate ? "≈ " : "от ") +
                      sum
                    : "Выбрано " + chosen.length + " из " + legs.length}
                  {review && (
                    <small>
                      {chosen
                        .map(
                          (o) =>
                            legName[o.leg] +
                            " · " +
                            (o.via ? "через " + o.via : o.title) +
                            (o.coach ? " · " + o.coach : ""),
                        )
                        .join(" / ")}
                    </small>
                  )}
                </div>
                <button
                  title="Открыть список для оформления (⌘⇧↩)"
                  aria-expanded={review}
                  onClick={() => setReview(!review)}
                >
                  <TicketCheck />
                  {review ? "Свернуть" : "К оформлению"}
                </button>
              </div>
              {conflict && (
                <p role="alert" className="tripClash">
                  Обратный рейс отправляется до прибытия. Измените время или
                  дату.
                </p>
              )}
              {review && !conflict && (
                <div className="bookingSteps">
                  {legs.map((l) => {
                    const item = chosen.find((o) => o.leg === l);
                    if (!item)
                      return (
                        <button
                          key={l}
                          className="textlink"
                          onClick={() => {
                            pick(l);
                            setReview(false);
                          }}
                        >
                          Выбрать · {legName[l]}
                        </button>
                      );
                    return (
                      <div key={l}>
                        <h4>
                          {legName[l]} ·{" "}
                          {pretty(
                            item.date || (l === "back" ? t.back : t.depart),
                          )}
                          {l === "hotel" && " – " + pretty(t.back)}
                        </h4>
                        {(item.parts || [item]).map((p, i) => {
                          const k = JSON.stringify([
                            item.id,
                            i,
                            ...(p.coach ? [p.coach] : []),
                          ]);
                          return (
                            <div className="bookingRow" key={k}>
                              {vehicle(p)}
                              <div className="grow">
                                <strong>
                                  {p.title} {p.times}
                                </strong>
                                <small>
                                  {[
                                    item.parts && pretty(p.date),
                                    p.coach,
                                    p.detail,
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </small>
                                {p.priceUrl && p.estimate && (
                                  <small>
                                    <Link url={p.priceUrl}>
                                      {p.priceSource ||
                                        (p.category === "Поезд"
                                          ? "UFS.Travel"
                                          : "Авиасейлс")}
                                    </Link>{" "}
                                    · ориентир на {pretty(p.priceDate)}
                                  </small>
                                )}
                              </div>
                              <Price o={{ ...p, stale: item.stale }} />
                              <Ticket o={p} />
                              <label className="check">
                                <input
                                  type="checkbox"
                                  checked={!!plan.done?.[k]}
                                  onChange={(e) =>
                                    setT("plan", {
                                      ...plan,
                                      done: {
                                        ...plan.done,
                                        [k]: e.target.checked,
                                      },
                                    })
                                  }
                                />
                                {l === "hotel" ? "Забронировано" : "Куплено"}
                              </label>
                            </div>
                          );
                        })}
                        {item.parts && (
                          <small>
                            {item.waits
                              ?.map((w) => w.city + " · " + w.wait)
                              .join(" / ") || item.via + " · " + item.wait}
                            {item.parts.some((p) => p.category === "Поезд") &&
                              " · Трансфер оплачивается отдельно"}
                          </small>
                        )}
                      </div>
                    );
                  })}
                  {fields.hotel &&
                    outbound?.arrival &&
                    outbound.arrival.slice(0, 10) !== checkIn && (
                      <p>
                        Прибытие {pretty(outbound.arrival.slice(0, 10))}, заезд{" "}
                        {pretty(checkIn)}. Проверьте ночи в отеле.
                      </p>
                    )}
                  <div className="row flex-wrap">
                    <small className="grow">
                      Оформите каждый заказ у поставщика и отметьте его здесь.
                    </small>
                    <button
                      disabled={
                        !costed.length ||
                        costed.some((o) => o.currency && o.currency !== "RUB")
                      }
                      onClick={() => {
                        const expenses = { ...t.expenses };
                        const transport = costed.filter(
                            (o) => o.leg !== "hotel",
                          ),
                          hotel = costed.find(
                            (o) =>
                              o.leg === "hotel" &&
                              (!o.currency || o.currency === "RUB"),
                          );
                        if (transport.length)
                          expenses["Проезд"] = String(
                            Math.round(
                              transport.reduce((a, b) => a + b.amount, 0) * 100,
                            ) / 100,
                          );
                        if (hotel)
                          expenses["Проживание"] = String(hotel.amount);
                        setT("expenses", expenses);
                        toast("Смета обновлена");
                      }}
                    >
                      Перенести цены в смету
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
          {leg === "hotel" &&
            outbound?.arrival &&
            outbound.arrival.slice(0, 10) !== checkIn && (
              <small className="stayNotice">
                Прибытие {pretty(outbound.arrival.slice(0, 10))}, заезд{" "}
                {pretty(checkIn)}.
              </small>
            )}
          {fields.bag &&
            listed.some(
              (o) =>
                o.leg === leg &&
                !o.assistant &&
                (o.category === "Самолёт" || o.parts),
            ) && (
              <small>
                В расписании нет данных о багаже. Уточните тариф у перевозчика.
              </small>
            )}
          {!checkingStays &&
            !loading &&
            (leg === "hotel"
              ? !validStay || (checkedAt && !plan?.stayPending)
              : checkedAt) &&
            !listed.some((o) => o.leg === leg) && (
              <p className="muted">
                {classes.length && leg !== "hotel"
                  ? "Нет тарифов для выбранных вагонов. Измените фильтры или обновите цены."
                  : leg === "hotel"
                    ? !validStay
                      ? "Выберите заезд до даты возвращения или измените возвращение в фильтрах."
                      : "Отели на эти даты не найдены. Проверьте город и дату заезда."
                    : fields.direct
                      ? "Прямые рейсы и поезда не найдены. Проверьте варианты с пересадками."
                      : "На выбранные даты не нашлось подходящих маршрутов. Попробуйте поменять дату выезда."}
              </p>
            )}
          {leg === "out" && early && (
            <div className="outDates" role="group" aria-label="Дата выезда">
              <button
                className="plain"
                aria-pressed={showEarly}
                onClick={() => setPickedDate("early")}
              >
                Прибытие до {pretty(x.start).replace(/\s*\d{4}\s*г\.$/, "")}
              </button>
              {original && (
                <button
                  className="plain"
                  aria-pressed={!showEarly}
                  onClick={() => setPickedDate("original")}
                >
                  Выезд {pretty(t.depart).replace(/\s*\d{4}\s*г\.$/, "")}
                </button>
              )}
            </div>
          )}
          {!!categories.length && (leg !== "hotel" || services.length > 1) && (
            <div
              className="routeModes"
              role="group"
              aria-label="Варианты маршрута"
            >
              {leg === "hotel" && services.length > 1
                ? ["", ...services].map((service) => (
                    <button
                      key={service}
                      className="plain"
                      aria-pressed={staySource === service}
                      onClick={() => pickSource(service)}
                    >
                      {service || "Все"}{" "}
                      <span>
                        {
                          stays.filter(
                            (o) => !service || o.provider === service,
                          ).length
                        }
                      </span>
                    </button>
                  ))
                : categories.map((c) => {
                    const Icon =
                      c === "Пересадка"
                        ? ArrowRightLeft
                        : c === "Самолёт"
                          ? Plane
                          : c === "Поезд"
                            ? TrainFront
                            : Hotel;
                    return (
                      <button
                        key={c}
                        aria-pressed={visibleMode === c}
                        data-mode={c}
                        className="plain"
                        onClick={() => chooseMode({ ...modes, [leg]: c })}
                      >
                        <Icon />
                        {c === "Пересадка"
                          ? "С пересадками"
                          : c === "Самолёт"
                            ? "Самолёты"
                            : c === "Поезд"
                              ? "Поезда"
                              : "Отели"}
                        <span>
                          {
                            listed.filter(
                              (o) => o.leg === leg && o.category === c,
                            ).length
                          }
                        </span>
                      </button>
                    );
                  })}
              {leg !== "hotel" && !(leg === "out" && early) && (
                <small>{pretty(leg === "out" ? t.depart : t.back)}</small>
              )}
            </div>
          )}
          {categories
            .filter((c) => c === visibleMode)
            .map((category) => {
              const rows = listed.filter(
                (o) =>
                  o.leg === leg &&
                  o.category === category &&
                  (leg !== "hotel" || !staySource || o.provider === staySource),
              );
              if (leg === "hotel")
                rows.sort(
                  (a, b) =>
                    Number(!!a.stale) - Number(!!b.stale) ||
                    Number(!!a.estimate) - Number(!!b.estimate) ||
                    (a.meters ?? Infinity) - (b.meters ?? Infinity) ||
                    (a.amount ?? Infinity) - (b.amount ?? Infinity),
                );
              if (!rows.length) return null;
              const late = (o) =>
                leg === "out" && !!x.start && o.arrival?.slice(0, 10) > x.start;
              const allLate = rows.every(late);
              if (leg === "out" && x.start) {
                const arrivalRank = (o) =>
                  !o.arrival || o.arrival.slice(0, 10) === x.start
                    ? 1
                    : late(o)
                      ? 2
                      : 0;
                rows.sort((a, b) => arrivalRank(a) - arrivalRank(b));
              }
              const limit = category === "Пересадка" ? 4 : 6;
              const full = unfold === leg + category;
              return (
                <section key={category}>
                  {leg === "hotel" && rows.some((o) => o.stale) && (
                    <small className="stayNotice">
                      Есть устаревшие предложения. Обновите цены перед выбором.
                    </small>
                  )}
                  {leg === "hotel" &&
                    rows.some((o) => o.nightly && !o.stale) && (
                      <small className="stayNotice">
                        ≈ По цене за ночь. Наличие на выбранные даты нужно
                        проверить.
                      </small>
                    )}
                  {allLate && (
                    <div className="arrivalNotice">
                      <span>
                        Прибытие после начала мероприятия ({pretty(x.start)}).
                      </span>
                      <button className="plain" popoverTarget={filterId}>
                        Изменить даты
                      </button>
                    </div>
                  )}
                  {rows
                    .filter((o, i) => full || i < limit || selected(o))
                    .map((o) => (
                      <div
                        key={o.id}
                        className={
                          "offerLine" +
                          (leg !== "hotel" ? " transportRow" : " stayRow")
                        }
                      >
                        <label>
                          <input
                            type="radio"
                            name={filterId + leg}
                            checked={selected(o)}
                            onChange={() => select(o)}
                          />
                          {o.image && <HotelPhoto src={o.image} />}
                          {leg !== "hotel" ? (
                            <span className="routeColumns">
                              <span className="journeyTime">
                                <strong className="transferTimes">
                                  {o.times?.split(" · ")[0] || o.title}
                                </strong>
                                <small>
                                  {o.date && o.arrival
                                    ? tripDates({
                                        depart: o.date,
                                        back: o.arrival.slice(0, 10),
                                      }).replace(/\s*\d{4}\s*г\.$/, "")
                                    : o.times?.split(" · ")[1] ||
                                      pretty(o.date)}
                                </small>
                              </span>
                              <span className="journeyPath">
                                <span className="travelModes">
                                  {(o.parts || [o])
                                    .filter(
                                      (p, i) =>
                                        i === 0 ||
                                        p.category !== o.parts[i - 1].category,
                                    )
                                    .map((p, i) => (
                                      <React.Fragment key={i}>
                                        {i > 0 && <ArrowRight />}
                                        {vehicle(p)}
                                      </React.Fragment>
                                    ))}
                                  {o.parts ? o.via : o.times ? o.title : ""}
                                </span>
                                <small>
                                  {[
                                    o.duration,
                                    !o.parts && o.detail,
                                    o.assistant && "ИИ",
                                  ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </small>
                                {!allLate && late(o) && (
                                  <small className="lateArrival">
                                    После начала мероприятия
                                  </small>
                                )}
                              </span>
                            </span>
                          ) : (
                            <>
                              {!o.image && vehicle(o)}
                              <span
                                className="grow min-w-0 stayInfo"
                                title={[o.title, o.detail].join(" · ")}
                              >
                                <strong>{o.title}</strong>
                                <small>{o.detail}</small>
                                {o.provider && <small>{o.provider}</small>}
                              </span>
                            </>
                          )}
                          {leg !== "hotel" && <Carriers row={o} />}
                          <span className="offerCost">
                            <Price o={o} />
                            {leg === "hotel" && !o.stale && (
                              <small>
                                {o.nightly
                                  ? cost(o.nightly) + " × " + o.duration
                                  : o.duration}
                              </small>
                            )}
                          </span>
                        </label>
                        {o.coach && (
                          <select
                            className="coachSelect"
                            aria-label={"Вагон · " + o.title}
                            value={o.coach}
                            onChange={(e) => select(o, e.target.value)}
                            title={o.choices
                              .map((c) => coachLabel(o, c))
                              .join("\n")}
                          >
                            {o.choices.map((c) => (
                              <option key={c} value={c}>
                                {c === o.coach ? c : coachLabel(o, c)}
                              </option>
                            ))}
                          </select>
                        )}
                        {o.parts ? <TransferDetails o={o} /> : <Ticket o={o} />}
                      </div>
                    ))}
                  {rows.length > limit && (
                    <button
                      className="textlink"
                      onClick={() => setUnfold(full ? "" : leg + category)}
                    >
                      {full
                        ? "Свернуть список"
                        : "Показать все · " + rows.length}
                    </button>
                  )}
                </section>
              );
            })}
        </div>
      )}
      <details className="requirements">
        <summary>
          Расходы и экспорт · учтено{" "}
          {Object.values(budget)
            .reduce<number>((s, v) => s + Number(v), 0)
            .toLocaleString("ru-RU")}{" "}
          ₽
        </summary>
        <h3>
          Моя смета ·{" "}
          {Object.values(budget)
            .reduce<number>((s, x) => s + Number(x), 0)
            .toLocaleString("ru-RU")}{" "}
          ₽
        </h3>
        <div className="grid grid-cols-3 gap-3">
          {[
            "Проезд",
            "Проживание",
            "Взнос",
            "Публикация",
            "Трансфер",
            "Суточные",
            "Другое",
          ].map((k) => (
            <Field
              key={k}
              label={k}
              type="number"
              min="0"
              value={budget[k]}
              on={(v) => setT("expenses", { ...t.expenses, [k]: v })}
            />
          ))}
        </div>
        <button
          onClick={() =>
            api.export({
              ext: "csv",
              text:
                "\uFEFFСтатья;Сумма в рублях\n" +
                Object.entries(budget)
                  .map(([k, v]) => k + ";" + Number(v))
                  .join("\n"),
            })
          }
        >
          Сохранить смету…
        </button>
      </details>
    </>
  );
}

function HotelPhoto({ src }) {
  const [img, set] = useState("");
  React.useEffect(() => {
    let on = true;
    api
      .photo(src)
      .then((s) => {
        if (on) set(s);
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [src]);
  return img ? <img alt="" src={img} /> : null;
}
export function Trips() {
  const { open, go } = useUI();
  const [removing, remove] = useState<Entry | null>(null);
  const trips = db.entries.filter((x) => x.trip);
  const [selected, pick] = useState("");
  const x = trips.find((v) => v.id === selected) || trips[0];
  if (!x)
    return (
      <div className="stack">
        <Empty icon={Plane} title="Нет запланированных поездок" />
        <button className="primary mx-auto" onClick={() => go("events")}>
          <Plane />
          Выбрать конференцию для поездки
        </button>
      </div>
    );
  return (
    <div className="stack tripDesk">
      <div className="ticketStrip" aria-label="Поездки" role="group">
        {trips.map((y) => {
          const t = y.trip,
            from = tripCity(t.from) || "Откуда",
            to = tripCity(t.to) || "Куда";
          const title = displayTitle(y);
          const short =
            (title + " " + y.title).match(
              /[（(]([A-ZА-ЯЁ][A-ZА-ЯЁ\d. -]{1,18})[)）]/u,
            )?.[1] || shortTitle(title);
          return (
            <div className="ticketSlot" key={y.id}>
              <button
                className="routeTicket"
                aria-pressed={x.id === y.id}
                title={[title, t.to].filter(Boolean).join("\n")}
                onClick={(e) => {
                  pick(y.id);
                  e.currentTarget.scrollIntoView({
                    block: "nearest",
                    inline: "nearest",
                  });
                }}
              >
                <span className="ticketBody">
                  <strong>
                    <span>{from}</span>
                    <span aria-hidden="true">→</span>
                    <span>{to}</span>
                  </strong>
                  <small>
                    {tripDates({
                      ...t,
                      depart:
                        (matchingPlan(t.plan, JSON.stringify(params(t))) &&
                          t.plan.options?.find(
                            (o) =>
                              o.leg === "out" && t.plan.selected?.out === o.id,
                          )?.date) ||
                        t.depart,
                    })}
                  </small>
                </span>
                <span className="ticketStub">
                  <small>{short}</small>
                </span>
              </button>
              <DropdownMenu.Root>
                <DropdownMenu.Trigger
                  className="plain ticketMenu"
                  aria-label={"Действия · " + to}
                  title="Действия с поездкой"
                >
                  <Ellipsis />
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    className="workspaceMenu"
                    collisionPadding={10}
                    align="end"
                    sideOffset={4}
                  >
                    <DropdownMenu.Item onSelect={() => open(y.id)}>
                      <TicketCheck />О мероприятии
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      className="removeTrip"
                      onSelect={() => remove(y)}
                    >
                      <Trash2 />
                      Удалить поездку
                    </DropdownMenu.Item>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          );
        })}
      </div>
      {removing && (
        <Modal title="Удалить поездку?" close={() => remove(null)}>
          <strong>
            {[tripCity(removing.trip.from), tripCity(removing.trip.to)]
              .filter(Boolean)
              .join(" → ")}{" "}
            · {tripDates(removing.trip)}
          </strong>
          <p>Маршрут и смета будут удалены. Мероприятие и заявка останутся.</p>
          <div className="row justify-end">
            <button onClick={() => remove(null)}>Отмена</button>
            <button
              className="removeTrip"
              onClick={() => {
                change(removing.id, { trip: undefined });
                remove(null);
              }}
            >
              Удалить поездку
            </button>
          </div>
        </Modal>
      )}
      <TripEditor x={x} key={x.id} standalone />
    </div>
  );
}
