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
import { eventFees } from "../desktop/eventFees.cjs";
import { inRub } from "../desktop/exchange.cjs";
import { point } from "../desktop/places.cjs";
import {
  params,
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
  ],
};
export const regions = () => [
  ...new Set(
    [region(), db.profile.home, ...db.orgs.map((x) => x.region)].filter(
      Boolean,
    ),
  ),
];
export function Explore({ group }: { group: Kind }) {
  const { run, busy, toast, go, open, firstSearch } = useUI();
  React.useEffect(() => {
    if (group === "events" && firstSearch?.current && !busy) {
      firstSearch.current = false;
      start();
    }
  }, [group, firstSearch, busy]);
  const [view, setView] = useState("matching");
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

  const saved = db.criteria[group] || {};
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
  const criteria = {
    ...saved,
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
    audience: saved.audience ?? db.profile.status ?? "",
    topics: uniqueTopics(saved.manualTopics ? saved.topics || [] : allTags()),
  };
  const update = (key, v) =>
    patch({
      criteria: {
        ...db.criteria,
        [group]: {
          ...saved,
          [key]: v,
          ...(key === "topics" ? { manualTopics: !!v } : {}),
        },
      },
    });
  const pickedRegions = criteria.region.split(/,\s*/).filter(Boolean);
  const [base, setBase] = useState("");
  const [selectedAgency, chooseAgency] = useState("");
  const [selected, pick] = useState("");

  const stored = db.entries.filter((x) => x.group === group);
  const entries = stored.filter((x) => {
    if (group === "events" && view === "removed") return x.dismissed;
    if (x.dismissed) return false;
    if (view === "star") return x.star;
    if (view === "all" && group !== "events") return true;
    if (group === "events" && view !== "all") {
      const tier = affinity(
        x,
        criteria.topics,
        (saved.focus || []).filter((t) => criteria.topics.includes(t)),
      ).tier;
      if (tier !== view) return false;
    }
    if (!x.countryCode && group === "funds") return false;
    if (!x.countryCode) return !x.source;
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
          x.hostShort,
          x.host,
          x.theme,
          x.place,
          x.terms,
          (x as any).evidence,
        ]
          .join(" ")
          .toLowerCase()
          .includes(criteria.q.trim().toLowerCase()) &&
        !(
          db.results.events?.criteria?.q === criteria.q &&
          db.results.events?.ids.includes(x.id)
        )
      )
        return false;
      if (
        criteria.language &&
        !x.languages?.toLowerCase().includes(criteria.language)
      )
        return false;
      if (
        criteria.participation &&
        !x.attendance
          ?.toLowerCase()
          .split(/[^а-яё]+/i)
          .includes(criteria.participation)
      )
        return false;
      if (
        criteria.cost &&
        !/бесплат|без взноса|(?:^|\s)0\s*(?:₽|руб|rub)|free/i.test(x.fees)
      )
        return false;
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
  const shown = entries
    .filter(
      (x) =>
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
    if (view !== "all" && view !== "related") setView("matching");
    chooseAgency("");
    pick("");
    setBase("");

    run(
      "search",
      {
        group,
        раздел: sections[group],
        ...criteria,
        ...(group === "funds"
          ? {
              студенческиеПрограммы:
                criteria.type === "Студенческие конкурсы" ||
                ["Студент", "Бакалавр", "Магистрант"].includes(
                  criteria.audience,
                )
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
                  ? "Тема, название конференции или аннотация"
                  : "Тема стажировки, метод или лаборатория"
            }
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
            · {periodLabel} · {topicSummary}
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
          <div className="grid grid-cols-3 gap-3">
            <Field
              label="Формат"
              options={formats[group]}
              value={saved.type}
              on={(v) => update("type", v)}
            />
            <Field
              label="Участник"
              options={[["", "Любой статус"], ...roles]}
              value={criteria.audience}
              on={(v) => update("audience", v)}
            />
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
          {group === "events" && (
            <div className="grid grid-cols-3 gap-3">
              <Field
                label="Участие"
                options={[
                  ["", "Любое"],
                  ["очно", "Очное"],
                  ["онлайн", "Онлайн"],
                  ["заочно", "Заочное"],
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
            </div>
          )}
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
      {group !== "events" && !db.settings.engine && (
        <button className="notice" onClick={() => go("settings")}>
          Подключите ChatGPT или Qwen для поиска <ChevronRight />
        </button>
      )}
      <div className="row resultHeading">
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
                setBase("");
              }
            }}
          >
            <ToggleGroupItem value="matching">Для меня</ToggleGroupItem>
            <ToggleGroupItem value="related">Смежные</ToggleGroupItem>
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
        {group === "events" && view !== "removed" && entries.length > 0 && (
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
            view === "removed"
              ? "Нет удалённых конференций"
              : view === "star"
                ? "В избранном пока пусто"
                : stored.length
                  ? "По этим условиям совпадений нет"
                  : "Здесь появятся найденные объявления"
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
  const location = where(x);
  return (
    <small className="searchMeta">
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
      {brief && (
        <span className="feeShort" title={hint}>
          {brief}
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
      {items.map((x: Entry) => (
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
                title={x.changed ? "Данные изменились" : x.read ? "" : "Новое"}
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
                {choose && x.deadline && (
                  <small className={x.deadline < day() ? "closed" : ""}>
                    {x.deadline < day()
                      ? "Приём закрыт"
                      : "До " + listDate(x.deadline)}
                  </small>
                )}
              </span>
              {!choose && (
                <span className="date" title={x.indexing}>
                  <strong>
                    {x.application?.stage ||
                      listDate(x.start) ||
                      (x.group === "events" ? "" : x.kind)}
                  </strong>
                  {x.deadline && (
                    <small className={x.deadline < day() ? "closed" : ""}>
                      {x.deadline < day()
                        ? "Приём закрыт"
                        : "До " + listDate(x.deadline)}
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
      ))}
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
    const source = x.source;
    api
      .eventFacts({
        source: source.replace(/^http:/i, "https:"),
        references: x.references || [],
      })
      .then((f) => {
        const item = db.entries.find((y) => y.id === x.id);
        if (!item || item.source !== source) return;
        const update: any = {};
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
              [item.indexing, f.indexing]
                .join("\n")
                .split("\n")
                .filter(Boolean),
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
        if (Object.keys(update).length) change(x.id, update);
      })
      .catch(() => {});
  }, [x.id, x.source]);
  const a = x.application,
    t = x.trip,
    fund = x.group === "funds";
  const [tab, select] = useState(tripTab && t ? "Поездка" : "Условия");
  const [participate, join] = useState(false);
  const [paper, setPaper] = useState("");
  const event = x.group === "events";
  const focus = db.criteria.events?.focus || [];
  const topics = db.criteria.events?.manualTopics
    ? db.criteria.events.topics || []
    : allTags();
  const match = event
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
  const [p, set] = useState<any>({
    role: "Докладчик",
    format:
      participation(x.attendance) === "Онлайн" ? "Дистанционное" : "Очное",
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
              <Facts x={x} />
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
                <Link url={x.source}>Первоисточник</Link>
                {x.place && (
                  <Link
                    url={
                      "https://maps.apple.com/?q=" + encodeURIComponent(x.place)
                    }
                  >
                    На карте
                  </Link>
                )}
                <Link url={x.apply}>Форма подачи</Link>
                <button
                  className="plain ml-auto"
                  onClick={() => change(x.id, { star: !x.star })}
                >
                  <Bookmark />
                  {x.star ? "Из избранного" : "В избранное"}
                </button>
              </div>
              <div className="row flex-wrap decisionBar">
                <Button onClick={() => (a ? select("Заявка") : join(true))}>
                  {a ? "Моя заявка" : "Подготовить заявку"}
                  <ArrowRight data-icon="inline-end" />
                </Button>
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
                  !t && (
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
              {event && <ApplicationGuide x={x} lines={requirements} />}
              {!fund && (
                <div className="grid grid-cols-2 gap-2">
                  <Field
                    label="Категория"
                    options={["Докладчик", "Слушатель", "Участник"]}
                    value={p.role}
                    on={(role) => set({ ...p, role })}
                  />
                  <Field
                    label="Участие"
                    options={["Очное", "Дистанционное"]}
                    value={p.format}
                    on={(format) => set({ ...p, format })}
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
                      role: fund ? "Заявитель" : p.role + " · " + p.format,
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
    <span className={"fare" + (o.estimate ? " estimate" : "")} title={hint}>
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
        ? "Номер"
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
  const { busy, run, toast, routes, queuedTrip } = useUI(),
    t = x.trip;
  const loading = routes.includes(x.id);
  const setT = (k, v) => change(x.id, { trip: { ...t, [k]: v } });
  const fields = params(t),
    key = JSON.stringify(fields);
  const plan = t.plan?.version === 2 && t.plan.key === key ? t.plan : null;
  const filterId = React.useId(),
    filters = React.useRef<HTMLDivElement>(null),
    toggle = React.useRef<HTMLButtonElement>(null);
  const [unfold, setUnfold] = useState("");
  const classes: string[] = fields.train ? t.classes || [] : [];
  const foreign = plan?.options?.some(
    (o) => !o.stale && o.currency && o.currency !== "RUB" && o.amount,
  );
  const fx = useRates(!!foreign);
  const options = (plan?.options || [])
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
    ...(fields.hotel && t.back > t.depart ? ["hotel"] : []),
  ];
  const [active, pick] = useState("out"),
    [review, setReview] = useState(false);
  const leg = legs.includes(active) ? active : legs[0];
  const chosen = legs
    .map((l) => options.find((o) => o.leg === l && selected(o)))
    .filter(Boolean);
  const costed = chosen.filter((o) => o.amount && !o.stale);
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
    if (loading) return;
    if (invalid) {
      if (!filters.current?.matches(":popover-open"))
        filters.current?.showPopover();
      return;
    }
    run(
      "trip",
      {
        ...fields,
        assistant,
        ...(assistant && classes.length ? { classes } : {}),
      },
      (r) => {
        const latest = db.entries.find((y) => y.id === x.id)?.trip;
        if (!latest || JSON.stringify(params(latest)) !== key) return;
        const old = latest.plan?.key === key ? latest.plan : null;
        const rows = r.options || [];
        if (!rows.length && old?.options.length && !assistant)
          return toast("Новых вариантов нет. Сохранили предыдущий подбор");
        const next = updatePlan(old, key, rows, assistant);
        change(x.id, { trip: { ...latest, plan: next } });
        if (assistant)
          toast(
            rows.length
              ? "Предложений с ценой · " + rows.length
              : "Дополнительных тарифов на эти даты нет",
          );
        if (rows.length && !old) pick(rows[0].leg);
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
        {invalid && <strong className="routeHint">{invalid}</strong>}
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
                placeholder={
                  automaticHub ? "Краснодар, Сочи" : "Город пересадки"
                }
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
                title="Проверка за 60, 30, 14, 7 и 2 дня до выезда, когда SciAtlas открыт. Без ИИ."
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
          {invalid ? "Указать маршрут" : "Фильтры"}
          {classes.length ? " · " + classes.length : ""}
        </button>
        <small className="grow">
          {[!standalone && tripDates(t), classes.join(", ")]
            .filter(Boolean)
            .join(" · ")}
        </small>
        <button
          className="primary"
          disabled={loading}
          onClick={() => search()}
          aria-label={
            plan && !loading && !invalid ? "Обновить цены и маршрут" : undefined
          }
          title="Проверить расписание и цены (⌘↩)"
        >
          {plan ? <RefreshCw /> : <Search />}
          {loading
            ? "Ищу билеты и отели…"
            : invalid || (plan ? "Обновить цены" : "Подобрать маршрут и отели")}
        </button>
        {plan && db.settings.engine && (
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
      {plan && (
        <div className="tripOffers">
          <div className="row flex-wrap">
            <div className="segments">
              {legs.map((l) => (
                <button
                  className={leg === l ? "on" : ""}
                  key={l}
                  onClick={() => pick(l)}
                >
                  {legName[l]} · {options.filter((o) => o.leg === l).length}
                </button>
              ))}
            </div>
            <small className="ml-auto">
              Проверено{" "}
              {new Date(plan.checked).toLocaleString("ru-RU", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </small>
          </div>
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
                        ? "Итого"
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
                                  {[p.coach, p.detail]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </small>
                                {p.priceUrl && p.estimate && (
                                  <small>
                                    <Link url={p.priceUrl}>
                                      {p.category === "Поезд"
                                        ? "UFS.Travel"
                                        : "Авиасейлс"}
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
                            {item.via} · {item.wait} на переезд. Трансфер в
                            сумму не входит.
                          </small>
                        )}
                      </div>
                    );
                  })}
                  {chosen.some(
                    (o) =>
                      o.leg === "out" && o.arrival?.slice(0, 10) > t.depart,
                  ) &&
                    fields.hotel && (
                      <p>Прибытие после даты заезда. Проверьте ночи в отеле.</p>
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
          {leg === "hotel" && <HotelProviders trip={t} />}
          {fields.bag &&
            options.some(
              (o) =>
                o.leg === leg &&
                !o.assistant &&
                (o.category === "Самолёт" || o.parts),
            ) && (
              <small>
                В расписании нет данных о багаже. Уточните тариф у перевозчика.
              </small>
            )}
          {!options.some((o) => o.leg === leg) && (
            <p className="muted">
              {classes.length && leg !== "hotel"
                ? "Нет тарифов для выбранных вагонов. Измените фильтры или обновите цены."
                : "На эти даты нет доступных данных."}
            </p>
          )}
          {["Пересадка", "Самолёт", "Поезд", "Отель"].map((category) => {
            const rows = options.filter(
              (o) => o.leg === leg && o.category === category,
            );
            if (!rows.length) return null;
            const limit = category === "Пересадка" ? 4 : 6;
            const full = unfold === leg + category;
            return (
              <section key={category}>
                <h4>
                  {category === "Пересадка" ? "С пересадкой" : category} ·{" "}
                  {leg === "hotel"
                    ? tripDates(t)
                    : pretty(leg === "out" ? t.depart : t.back)}
                </h4>
                {rows
                  .filter((o, i) => full || i < limit || selected(o))
                  .map((o) => (
                    <div key={o.id} className="offerLine">
                      <label>
                        <input
                          type="radio"
                          name={filterId + leg}
                          checked={selected(o)}
                          onChange={() => select(o)}
                        />
                        {o.image && <HotelPhoto src={o.image} />}
                        {o.parts ? (
                          <span className="grow min-w-0">
                            <strong className="transferTimes">
                              {o.times || o.title}
                            </strong>
                            <small className="transferVia">
                              {vehicle(o.parts[0])}
                              {vehicle(o.parts[1])} Через {o.via} · {o.wait} на
                              пересадку
                            </small>
                          </span>
                        ) : (
                          <>
                            {vehicle(o)}
                            <span className="grow min-w-0">
                              <strong>{o.times || o.title}</strong>
                              <small>
                                {[
                                  o.times && o.title,
                                  o.detail,
                                  o.assistant && "ИИ",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </small>
                            </span>
                          </>
                        )}
                        <span className="offerCost">
                          <Price o={o} />
                          <small>{o.duration}</small>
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
                      {o.parts ? (
                        <details className="transferDetails">
                          <summary>Два билета</summary>
                          {o.parts.map((p) => (
                            <div key={p.category} className="transferLeg">
                              {vehicle(p)}
                              <div>
                                <b>{p.times}</b>
                                <small>
                                  {[p.number, p.detail]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </small>
                              </div>
                              {p.amount && <Price o={p} />}
                              <Ticket o={p} />
                            </div>
                          ))}
                          <small>
                            Переезд между вокзалом и аэропортом оплачивается
                            отдельно.
                          </small>
                        </details>
                      ) : (
                        <Ticket o={o} />
                      )}
                    </div>
                  ))}
                {rows.length > limit && (
                  <button
                    className="textlink"
                    onClick={() => setUnfold(full ? "" : leg + category)}
                  >
                    {full ? "Свернуть список" : "Показать все · " + rows.length}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}
      <details className="requirements">
        <summary>Расходы и экспорт</summary>
        <h3>
          Моя смета ·{" "}
          {Object.values(t.expenses ?? {})
            .reduce<number>((s, x) => s + Number(x), 0)
            .toLocaleString("ru-RU")}{" "}
          ₽
        </h3>
        <div className="grid grid-cols-3 gap-3">
          {[
            "Проезд",
            "Проживание",
            "Взнос",
            "Трансфер",
            "Суточные",
            "Другое",
          ].map((k) => (
            <Field
              key={k}
              label={k}
              type="number"
              min="0"
              value={t.expenses?.[k]}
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
                Object.entries(t.expenses ?? {})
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

function HotelProviders({ trip }) {
  const city = (trip.to || "")
    .split(/[,·]/)[0]
    .toLowerCase()
    .trim()
    .replace(/^г\.\s*/, "");
  const routes = [
    ["ереван|yerevan|erevan|երևան", "yerevan", "luchshie-oteli-erevana"],
    ["челябинск|chelyabinsk", "chelyabinsk", "oteli-v-chelyabinske"],
    ["москва|moscow", "moscow", "oteli-v-moskve"],
    [
      "санкт-петербург|saint petersburg",
      "saint-petersburg",
      "oteli-v-sankt-peterburge",
    ],
    [
      "ростов-на-дону|rostov-on-don",
      "rostov-on-don",
      "oteli-v-rostove-na-donu",
    ],
    ["казань|kazan", "kazan", "oteli-v-kazani"],
    ["сочи|sochi", "sochi", "oteli-v-sochi"],
  ].find(([names]) => names.split("|").includes(city));
  if (!routes) return null;
  const query = new URLSearchParams({
    checkin: trip.depart,
    checkout: trip.back,
    adults: "1",
  });
  return (
    <div className="row flex-wrap hotelProviders">
      <Link url={"https://travel.yandex.ru/hotels/" + routes[1] + "/?" + query}>
        Яндекс Путешествия
      </Link>
      <Link
        url={"https://www.ozon.ru/travel/hotels/category/" + routes[2] + "/"}
      >
        Ozon Travel · отели города
      </Link>
    </div>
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
            title.match(/\(([A-ZА-ЯЁ][A-ZА-ЯЁ\d. -]{1,18})\)/u)?.[1] ||
            shortTitle(title);
          return (
            <button
              key={y.id}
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
                <small>{tripDates(t)}</small>
              </span>
              <span className="ticketStub">
                <TicketCheck />
                <small>{short}</small>
              </span>
            </button>
          );
        })}
      </div>
      <button
        className="plain eventShortcut"
        title={displayTitle(x)}
        onClick={() => open(x.id)}
      >
        <span className="truncate">{displayTitle(x)}</span>
        <ChevronRight />
      </button>
      <TripEditor x={x} key={x.id} standalone />
    </div>
  );
}
