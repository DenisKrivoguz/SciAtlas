import { forVisitors } from "../desktop/eventPurpose.cjs";
import { shortlist, localAdvice } from "./advisor";
import { audienceOf } from "../desktop/audience.cjs";
import { submissionDate } from "./submission";
import { Button } from "@/components/ui/button";
import { Countries } from "./choices";
import { parseFees } from "../desktop/eventFees.cjs";
import { useDrawerGesture } from "./mobile";
import { nextCheck, params, updatePlan } from "./tripPlan";
import { titleSearch, displayTitle } from "./eventText";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Home,
  CalendarDays,
  PanelsTopLeft,
  Landmark,
  Globe2,
  Presentation,
  Handshake,
  ClipboardList,
  Bookmark,
  BriefcaseBusiness,
  Users,
  Settings2,
  CircleUserRound,
  PanelLeft,
  ChevronRight,
  ChevronLeft,
  Plus,
  X,
  MessageCircle,
  Search,
  ArrowUp,
  ArrowRight,
  FileText,
  MapPin,
  Check,
  Trash2,
  LoaderCircle,
  Download,
  BookOpen,
} from "lucide-react";
import {
  api,
  addResults,
  init,
  db,
  patch,
  change,
  id,
  day,
  pretty,
  useDB,
  kinds,
  Kind,
  sections,
  calendarFile,
  schedule,
  allTags,
  region,
  fail,
} from "./model";
import {
  Context,
  useUI,
  Modal,
  Field,
  Tags,
  Calendar,
  Reply,
  Empty,
  Link,
} from "./ui";
import { Lookup } from "./Metrics";
import {
  autoTags,
  pubInput,
  eventIsVisible,
  currentEventTopics,
} from "./model";
import { Settings, Profile } from "./Personal";
import { Manual, Detail, Rows, Explore, Trips, useRates } from "./Explore";
import {
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarGroup,
  SidebarGroupLabel,
} from "@/components/ui/sidebar";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronsUpDown, ChevronDown } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import "./styles.css";
const pages: any = {
  home: ["Обзор", Home],
  calendar: ["Календарь", CalendarDays],
  events: ["Конференции", Presentation],
  visits: ["Мероприятия", Handshake],
  funds: ["Финансирование", Landmark],
  mobility: ["Мобильность", Globe2],
  applications: ["Мои заявки", ClipboardList],
  trips: ["Мои поездки", BriefcaseBusiness],
  favorites: ["Избранное", Bookmark],
  contacts: ["Контакты", Users],
  chat: ["Ассистент", MessageCircle],
  profile: ["Личный кабинет", CircleUserRound],
  settings: ["Настройки", Settings2],
};
const groups = [
  ["", "home", "calendar", "chat"],
  ["Возможности", "events", "visits", "funds", "mobility"],
  ["Моя работа", "applications", "trips", "favorites", "contacts"],
];
function Welcome() {
  const { busy, go, firstSearch } = useUI();
  const [step, set] = useState(0),
    [importing, wait] = useState(false),
    [incomplete, partial] = useState(false);
  const [countries, areas] = useState<string[]>(
    db.criteria.events?.countries || ["RU"],
  );
  const close = () => patch({ welcome: false });
  const disabled = importing || !!busy;
  function search() {
    if (disabled || !countries.length || !allTags().length) return;
    const events = {
      ...db.criteria.events,
      countries,
      manualTopics: false,
      period: "12",
    };
    firstSearch.current = true;
    patch({ welcome: false, criteria: { ...db.criteria, events } });
    go("events");
  }
  function review(tags: string[]) {
    const fromTitles = autoTags();
    patch({
      ignoredTopics: [
        ...new Set([
          ...(db.ignoredTopics || []),
          ...fromTitles.filter((t) => !tags.includes(t)),
        ]),
      ].filter((t) => !tags.includes(t)),
      tags: {
        ...db.tags,
        current: tags.filter((t) => !fromTitles.includes(t)),
      },
    });
  }
  return (
    <Modal
      title={
        [
          "Добро пожаловать в SciQuest",
          "Научный помощник",
          "Научный профиль",
          "Темы и страны",
        ][step]
      }
      close={close}
    >
      {step > 0 && (
        <div className="setupSteps" aria-label="Этапы настройки">
          {["Помощник", "Профиль", "Поиск"].map((label, i) => (
            <span
              key={label}
              aria-current={step === i + 1 ? "step" : undefined}
            >
              {step > i + 1 ? <Check /> : i + 1} {label}
            </span>
          ))}
        </div>
      )}
      {step === 0 && (
        <div className="welcome">
          <img src="./mark.png" width="102" alt="" />
          <h2>Конференции по вашим публикациям</h2>
          <p>
            Выберите помощника и найдите свой профиль по ФИО или ORCID. SciQuest
            загрузит открытые публикации и предложит темы для поиска.
          </p>
        </div>
      )}
      {step === 1 && <Settings compact />}
      {step === 2 && (
        <>
          <Lookup
            compact
            onBusy={wait}
            onDone={(_, part) => {
              wait(false);
              partial(!!part);
              set(3);
            }}
          />
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm">
                Заполнить вручную <ChevronDown data-icon="inline-end" />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Profile compact />
            </CollapsibleContent>
          </Collapsible>
        </>
      )}
      {step === 3 && (
        <div className="setupReview stack">
          {(db.profile.name || db.profile.latin || db.papers.length > 0) && (
            <div className="profileSummary">
              <b>{db.profile.name || db.profile.latin || db.profile.orcid}</b>
              <small>
                {db.profile.orcid && "ORCID " + db.profile.orcid + " · "}
                Публикации · {db.papers.length}
                {incomplete ? " · загружены частично" : ""}
              </small>
              {!!db.papers.length && (
                <details>
                  <summary>Посмотреть публикации</summary>
                  <ol>
                    {db.papers.map((title, i) => (
                      <li key={i}>{title}</li>
                    ))}
                  </ol>
                </details>
              )}
            </div>
          )}
          <div>
            <h4>{autoTags().length ? "Темы по публикациям" : "Темы поиска"}</h4>
            {!allTags().length && <small>Добавьте тему и нажмите Enter.</small>}
            <Tags values={allTags()} on={review} />
          </div>
          <div>
            <Countries values={countries} on={areas} />
          </div>
          <small>Период поиска · ближайшие 12 месяцев</small>
        </div>
      )}
      <div className="row flex-wrap pt-3">
        <Button variant="ghost" onClick={close}>
          {step === 3 ? "Открыть SciQuest" : "Настроить позже"}
        </Button>
        <div className="grow" />
        {step > 0 && (
          <Button
            variant="outline"
            disabled={disabled}
            onClick={() => set(step - 1)}
          >
            Назад
          </Button>
        )}
        {step === 3 ? (
          <Button
            disabled={disabled || !allTags().length || !countries.length}
            onClick={search}
          >
            <Search data-icon="inline-start" />
            Найти конференции
          </Button>
        ) : (
          <Button
            disabled={disabled}
            onClick={() => {
              if (step === 2)
                document.getElementById("save-affiliation")?.click();
              set(step + 1);
            }}
          >
            {["Начать", "Продолжить", "Далее"][step]}
            <ArrowRight data-icon="inline-end" />
          </Button>
        )}
      </div>
    </Modal>
  );
}
function Composer() {
  const { go, run, busy } = useUI();
  const [value, set] = useState(""),
    [web, online] = useState(false);
  function send() {
    if (!value.trim() || busy) return;
    const q = value.trim();
    const askEvents =
      /кму|форум|выставк|спутник|конгресс|экспо|нетворк|конфер|тезис|выступ|доклад|симпозиум|мероприяти|опубликов|conference|abstract/i.test(
        q,
      );
    const roles = db.criteria.events?.audience ?? db.profile.status ?? "";
    const matches = shortlist(
      db.entries,
      q,
      day(),
      roles,
      currentEventTopics(),
    );
    const previous = db.history.at(-1)?.cards;
    const local =
      askEvents &&
      /сроч|подбер|найд|посовет|порекоменд|куда|когда|где|каки|каку|успе|хочу|покаж|нуж|ближай|подход|список|скоро/i.test(
        q,
      ) &&
      !web &&
      !/напиши|подготовь|составь|черновик|отредакт|переведи|придумай|объясни|сформулируй/i.test(
        q,
      );
    if (local) {
      patch({
        history: [
          ...db.history,
          { q, ...localAdvice(matches, q), local: true },
        ],
      });
      go("chat");
      set("");
      return;
    }
    const refs = askEvents
      ? matches
      : previous?.length
        ? previous
            .map((id) => db.entries.find((e) => e.id === id && !e.dismissed))
            .filter(Boolean)
            .map((x) => ({
              id: x.id,
              title: displayTitle(x),
              city: x.city,
              start: x.start,
              due: submissionDate(x),
              evidence: x.submission?.slice(0, 120),
            }))
        : [];
    run(
      "chat",
      {
        ...(refs.length
          ? {
              catalog: refs
                .slice(0, 3)
                .map(({ id, score, ...publicFields }) => publicFields),
            }
          : {}),
        history: db.history
          .filter((h) => !h.local)
          .slice(-4)
          .map((x) => [x.q, x.answer.slice(0, 2000)]),
        q,
        web,
      },
      (r) =>
        patch({
          history: [
            ...db.history,
            { q, ...r, cards: refs.slice(0, 3).map((x) => x.id) },
          ],
        }),
    );
    if (db.settings.engine) {
      go("chat");
      set("");
    }
  }
  return (
    <div className="compose">
      <textarea
        aria-label="Вопрос помощнику"
        placeholder="Спросите о конференции, заявке или поездке…"
        value={value}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
      />
      <div className="row">
        <button
          className={"plain " + (web ? "blue" : "")}
          onClick={() => online(!web)}
          aria-pressed={web}
        >
          <Globe2 />
          Поиск в интернете{web && <Check />}
        </button>
        <small className="ml-auto">
          {db.settings.engine === "codex"
            ? api.platform === "android"
              ? "Тариф ChatGPT"
              : "ChatGPT"
            : db.settings.engine === "qwen"
              ? "Qwen"
              : ""}
        </small>
        <button
          title="Отправить"
          className="primary send"
          disabled={busy || !value.trim()}
          onClick={send}
        >
          <ArrowUp />
        </button>
      </div>
    </div>
  );
}
function SearchTime({ start }: { start: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - start) / 1000));
  return (
    <span className="searchClock" aria-label="Время поиска">
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}
function HomePage() {
  const tags = currentEventTopics();

  const { open, go } = useUI();
  const today = day();
  const relevant = db.entries.filter(
    (x) =>
      !x.dismissed &&
      (!(x.end || x.start || x.deadline) ||
        (x.end || x.start || x.deadline) >= today),
  );
  const recent = relevant.filter(
    (x) => !x.read && (forVisitors(x) || eventIsVisible(x, tags)),
  );
  const planned = relevant.filter(
    (x) => x.star || x.calendar || x.application || x.trip,
  );
  const attention = planned
    .map((x) => {
      const due =
        x.group === "events" && !forVisitors(x)
          ? submissionDate(x)
          : x.deadline;
      const date =
        due &&
        due >= today &&
        !/отправ|принят|отклон/i.test(x.application?.status || "")
          ? due
          : "";
      const label =
        date && date === x.abstractDue
          ? "Тезисы"
          : date && date === x.paperDue
            ? "Статья"
            : forVisitors(x)
              ? "Регистрация"
              : "Подача";
      return { x, date, label };
    })
    .filter(
      ({ x, date }) =>
        x.changed ||
        (date && Date.parse(date) - Date.parse(today) <= 30 * 86400000),
    )
    .sort(
      (a, b) =>
        Number(!!b.x.changed) - Number(!!a.x.changed) ||
        a.date.localeCompare(b.date),
    );
  const preview = recent
    .filter((x) => !attention.slice(0, 4).some((a) => a.x.id === x.id))
    .slice(0, 3);
  return (
    <div className="overview">
      <div className="overviewmain">
        <div>
          <small className="dateline">
            {new Date().toLocaleDateString("ru-RU", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </small>
          <h1>
            {db.profile.name?.trim() || db.profile.latin?.trim()
              ? "Здравствуйте, " +
                (db.profile.name?.trim().split(/\s+/)[1] ||
                  db.profile.name?.trim() ||
                  db.profile.latin.trim().split(/\s+/)[0])
              : "Научный поиск"}
          </h1>
        </div>
        <div className="flex flex-col gap-2">
          <h3>
            {db.entries.length ? "Новые возможности" : "Поиск возможностей"}
          </h3>
          <div className="quick" aria-label="Разделы поиска">
            {["events", "visits", "funds", "mobility"].map((k, i) => {
              const [label, Icon] = pages[k],
                count = recent.filter((x) =>
                  k === "visits"
                    ? forVisitors(x)
                    : x.group === k && !forVisitors(x),
                ).length;
              return (
                <button key={k} className="line" onClick={() => go(k)}>
                  <span className={"symbol tone" + i}>
                    <Icon />
                  </span>
                  <span className="grow">
                    <b>{label}</b>
                  </span>
                  {count > 0 && <b className="blue">{count}</b>}
                  <ChevronRight />
                </button>
              );
            })}
          </div>
        </div>
        {attention.length > 0 && (
          <section>
            <h3>Требуют внимания</h3>
            {attention.slice(0, 4).map(({ x, date, label }) => (
              <button
                key={x.id}
                className="line actionLine"
                onClick={() => open(x.id)}
              >
                <span className="grow truncate">{displayTitle(x)}</span>
                <small className="blue">
                  {x.changed
                    ? "Изменились условия"
                    : label +
                      " · " +
                      (date === today ? "сегодня" : pretty(date))}
                </small>
                <ChevronRight />
              </button>
            ))}
          </section>
        )}
        {planned.length > 0 && (
          <section>
            <h3>Мои планы</h3>
            <div className="flex flex-wrap gap-2 mt-2">
              {["applications", "trips", "favorites"].map((k) => {
                const [label, Icon] = pages[k],
                  total = planned.filter(
                    (x) =>
                      x[
                        k === "trips"
                          ? "trip"
                          : k === "favorites"
                            ? "star"
                            : "application"
                      ],
                  ).length;
                return total > 0 ? (
                  <Button
                    key={k}
                    size="sm"
                    variant="outline"
                    onClick={() => go(k)}
                  >
                    <Icon data-icon="inline-start" />
                    {label} · {total}
                  </Button>
                ) : null;
              })}
            </div>
          </section>
        )}
        {preview.length > 0 ? (
          <section>
            <h3 className="mb-2">Новые результаты</h3>
            <Rows items={preview} />
          </section>
        ) : (
          !db.entries.length && (
            <button className="profileRow" onClick={() => go("profile")}>
              <BookOpen />
              <span>
                <b>Публикации и научные интересы</b>
                <small>
                  {db.papers.length || allTags().length
                    ? "Работ · " +
                      db.papers.length +
                      "    Тем · " +
                      allTags().length
                    : "Добавьте свои статьи, чтобы подобрать темы поиска"}
                </small>
              </span>
              <ChevronRight className="ml-auto" />
            </button>
          )
        )}
        <Composer />
      </div>
      <aside>
        <Calendar compact />
      </aside>
    </div>
  );
}
function Contacts() {
  const [draft, set] = useState<any>(null);
  return (
    <>
      <button className="primary mb-4" onClick={() => set({ id: id() })}>
        <Plus />
        Новый контакт
      </button>
      {db.contacts.length === 0 && (
        <Empty icon={Users} title="Сохраните коллегу и заметку о встрече" />
      )}
      {db.contacts.map((x) => (
        <button className="line" key={x.id} onClick={() => set(x)}>
          <CircleUserRound />
          <span>
            {x.name}
            <small>
              {x.org} · {x.email}
            </small>
          </span>
          <ChevronRight className="ml-auto" />
        </button>
      ))}
      {draft && (
        <Modal title="Контакт" close={() => set(null)}>
          {Object.entries({
            name: "Имя",
            org: "Организация",
            email: "Электронная почта",
            notes: "Где встретились и о чём договорились",
          }).map(([k, l]) => (
            <Field
              key={k}
              label={l}
              area={k === "notes"}
              value={draft[k]}
              on={(v) => set({ ...draft, [k]: v })}
            />
          ))}
          <div className="row">
            <button
              className="primary"
              disabled={!draft.name?.trim()}
              onClick={() => {
                patch({
                  contacts: [
                    draft,
                    ...db.contacts.filter((x) => x.id !== draft.id),
                  ],
                });
                set(null);
              }}
            >
              Сохранить
            </button>
            {db.contacts.some((x) => x.id === draft.id) && (
              <button
                onClick={() => {
                  if (confirm("Удалить контакт?")) {
                    patch({
                      contacts: db.contacts.filter((x) => x.id !== draft.id),
                    });
                    set(null);
                  }
                }}
              >
                Удалить
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
function Page({ page }) {
  const { go, open } = useUI();
  switch (page) {
    case "home":
      return <HomePage />;
    case "contacts":
      return <Contacts />;
    case "settings":
      return <Settings />;
    case "profile":
      return <Profile />;
    case "chat":
      return (
        <div className="chat stack">
          {!!db.history.length && (
            <button
              className="plain ml-auto"
              onClick={() => {
                if (confirm("Очистить историю?")) patch({ history: [] });
              }}
            >
              <Trash2 />
              Очистить
            </button>
          )}
          {!db.history.length && (
            <Empty icon={MessageCircle} title="Задайте вопрос">
              {!db.settings.engine && (
                <button onClick={() => go("settings")}>
                  Выбрать помощника
                </button>
              )}
            </Empty>
          )}
          {db.history.map((h, i) => (
            <div key={i}>
              <b>{h.q}</b>
              <Reply data={h} />
              {h.cards?.length > 0 && (
                <div className="adviceRows">
                  {h.cards.map((id) => {
                    const x = db.entries.find(
                      (y) => y.id === id && !y.dismissed,
                    );
                    if (!x) return null;
                    const due =
                      (/стать[яиую]/i.test(h.q) &&
                        !/тезис/i.test(h.q) &&
                        x.paperDue) ||
                      submissionDate(x);
                    return (
                      <button key={id} onClick={() => open(id)}>
                        <span>
                          <b>{displayTitle(x)}</b>
                          <small>
                            {[
                              x.city,
                              pretty(x.start),
                              ...audienceOf(x),
                              due
                                ? due < day()
                                  ? "Срок прошёл"
                                  : (due === x.abstractDue
                                      ? "Тезисы до "
                                      : due === x.paperDue
                                        ? "Статья до "
                                        : "Подача до ") + pretty(due)
                                : "Уточнить срок",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                        </span>
                        <ChevronRight />
                      </button>
                    );
                  })}
                </div>
              )}
              {h.local && (
                <button className="textlink" onClick={() => go("events")}>
                  Все конференции
                </button>
              )}
            </div>
          ))}
          <Composer />
        </div>
      );
    case "calendar":
      return (
        <>
          <Calendar />
          {schedule().length > 0 && (
            <button
              className="mt-4"
              onClick={() => api.export({ text: calendarFile(), ext: "ics" })}
            >
              <Download />
              Экспорт в календарь
            </button>
          )}
        </>
      );
    case "visits":
      return <Explore group="events" visitors key="visits" />;
    case "trips":
      return <Trips />;
    case "applications":
    case "favorites":
      return (
        <Rows
          items={db.entries.filter((x) =>
            page === "applications" ? x.application : x.star,
          )}
          empty={
            {
              applications:
                "Создайте заявку из карточки мероприятия или конкурса",

              favorites: "Отметьте интересные объявления закладкой",
            }[page]
          }
        />
      );
    default:
      return <Explore group={page} key={page} />;
  }
}
import { useUpdates } from "./Updates";
function App() {
  const data = useDB();
  const firstSearch = useRef(false);
  const feeCurrencies = React.useMemo(
    () =>
      [
        ...new Set(
          data.entries.flatMap((x) =>
            x.group === "events" && x.fees
              ? parseFees(x.fees, x.countryCode)
                  .filter((p) => p.code !== "RUB" && p.amount > 0)
                  .map((p) => p.code)
              : [],
          ),
        ),
      ]
        .sort()
        .join(","),
    [data.entries],
  );
  useRates(!!feeCurrencies, feeCurrencies);
  const updates = useUpdates(data.settings.updates);
  const hasUpdate = updates.next && !updates.next.missing;
  const [hiddenRelease, hideRelease] = useState("");
  useEffect(() => {
    document.documentElement.dataset.appearance = data.settings.theme;
    api.theme(data.settings.theme);
  }, [data.settings.theme]);
  const [page, go] = useState("home"),
    [detail, show] = useState(""),
    [showTrip, tripTab] = useState(false),
    [manual, create] = useState(false),
    [find, search] = useState(""),
    [small, collapse] = useState(
      api.platform === "android" && innerWidth < 990,
    ),
    [busy, job] = useState(""),
    [msg, message] = useState(""),
    [status, info] = useState(""),
    [error, warn] = useState("");
  const live = useRef(new Set<string>());
  const initialIDs = useRef(new Set<string>());
  const [newCount, setNewCount] = useState(0),
    [details, setDetails] = useState("");
  const [searchStart, startTime] = useState(0),
    [found, setFound] = useState(0);
  useDrawerGesture(api.platform === "android", small, collapse);
  const [routes, setRoutes] = useState<string[]>([]);
  const requests = useRef(new Set<string>());
  const [fareQueue, setFareQueue] = useState<any>(null);
  useEffect(() => {
    if (!busy && fareQueue) {
      setFareQueue(null);
      const trip = db.entries.find((x) => x.id === fareQueue.id)?.trip;
      if (
        !trip ||
        JSON.stringify(params(trip)) !== fareQueue.key ||
        db.settings.engine !== fareQueue.engine
      )
        return toast("Маршрут или помощник изменился. Повторите поиск цен.");
      void run("trip", fareQueue.input, fareQueue.success);
    }
  }, [busy, fareQueue]);
  useEffect(() => {
    let stopped = false,
      checking = false;
    const attempts = new Map<string, number>();
    async function refresh() {
      if (stopped || checking || db.welcome) return;
      checking = true;
      try {
        for (const x of db.entries) {
          if (stopped) return;
          const t = x.trip,
            d = nextCheck(t);
          if (
            !d ||
            d > day() ||
            t.depart < day() ||
            Date.now() - (attempts.get(x.id) || 0) < 3600000
          )
            continue;
          attempts.set(x.id, Date.now());
          try {
            const rows = await api.refreshTrip({
              ...params(t),
              arriveBefore: t.fixedDeparture ? undefined : x.start,
            });
            const now = db.entries.find((y) => y.id === x.id)?.trip;
            if (
              stopped ||
              !rows?.length ||
              !now?.watch ||
              now.plan !== t.plan ||
              JSON.stringify(params(now)) !== t.plan.key
            )
              continue;
            change(x.id, {
              trip: { ...now, plan: updatePlan(now.plan, t.plan.key, rows) },
            });
          } catch {}
        }
      } finally {
        checking = false;
      }
    }
    const first = setTimeout(refresh, 24000),
      loop = setInterval(refresh, 30 * 60 * 1000);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(loop);
    };
  }, []);
  const refreshed = useRef(new Set<string>());
  useEffect(() => {
    let disposed = false,
      running = false;
    const checkGroup = async (
      group: "events" | "funds" | "visits" | "mobility",
    ) => {
      const mode = db.settings.refresh || "daily";
      const last = db.results[group]?.criteria;
      const key = group + "Checked";
      if (
        !last ||
        disposed ||
        db.welcome ||
        mode === "off" ||
        (mode === "launch" && refreshed.current.has(group)) ||
        (mode === "daily" && db.settings[key] === day())
      )
        return;
      const saved = db.criteria[group] || {};
      const criteria = {
        ...last,
        ...saved,
        audience: saved.audience ?? db.profile.status ?? "",
        countries: saved.countries || last.countries || ["RU"],
        group: group === "visits" ? "events" : group,
        visitors: group === "visits",
        region: group === "funds" ? (saved.region ?? last.region) : "",
        extra: group === "funds" ? saved.extra : "",
        topics: saved.manualTopics ? saved.topics || [] : allTags(),
      };
      if (saved.period === "year") {
        const year = new Date().getFullYear() + 1;
        criteria.from = year + "-01-01";
        criteria.to = year + "-12-31";
      } else if (
        saved.period !== "custom" &&
        (saved.period || (!saved.from && !saved.to))
      ) {
        const end = new Date(),
          date = end.getDate();
        end.setMonth(end.getMonth() + Number(saved.period || 12) + 1, 0);
        end.setDate(Math.min(date, end.getDate()));
        criteria.from = day();
        criteria.to = day(end);
      }
      refreshed.current.add(group);
      try {
        const rows = await api.refreshEvents(criteria);
        if (disposed || db.settings.refresh === "off") return;
        if (rows.length)
          addResults(
            group === "visits" ? "events" : group,
            rows,
            criteria,
            undefined,
            true,
          );
        patch({ settings: { ...db.settings, [key]: day() } });
      } catch {
        refreshed.current.delete(group);
      }
    };
    const check = async () => {
      if (running || disposed || document.hidden) return;
      running = true;
      try {
        await checkGroup("events");
        await checkGroup("funds");
        await checkGroup("visits");
        await checkGroup("mobility");
      } finally {
        running = false;
      }
    };
    const t = setTimeout(check, 15000),
      loop = setInterval(check, 30 * 60 * 1000);
    return () => {
      disposed = true;
      clearTimeout(t);
      clearInterval(loop);
    };
  }, [data.settings.refresh]);
  const timer = useRef<any>(null);
  function toast(s) {
    message(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => message(""), 4500);
  }
  function open(uid, route = false) {
    tripTab(route === true);
    message("");
    change(uid, { read: true, changed: false });
    show(uid);
    search("");
  }
  useEffect(() => {
    api.progress((value) => {
      if (typeof value === "string") info(value);
      else if (value.queued && !value.background)
        setDetails(value.details + "/" + value.queued);
      else if (value.items && kinds.includes(value.group)) {
        if (value.background) {
          if (db.settings.refresh !== "off")
            addResults(
              value.group,
              value.items,
              value.criteria,
              undefined,
              true,
            );
          return;
        }
        const ids = live.current;
        addResults(value.group, value.items, value.criteria, ids);
        const current = db.entries.filter((x) => ids.has(x.id) && !x.dismissed);
        setFound(current.length);
        setNewCount(
          current.filter((x) => !initialIDs.current.has(x.id)).length,
        );
      }
    });
  }, []);
  useEffect(() => {
    function keys(e) {
      if (!e.metaKey) return;
      if (e.code === "Comma") {
        e.preventDefault();
        go("settings");
      }
      if (["KeyK", "KeyF"].includes(e.code) && !e.shiftKey) {
        e.preventDefault();
        document.querySelector<HTMLInputElement>("#find")?.focus();
      }
      if (e.code === "KeyN" && !document.querySelector("dialog")) {
        e.preventDefault();
        create(true);
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  const [queued, setQueued] = useState<any>(null);
  useEffect(() => {
    if (busy || !queued || fareQueue) return;
    setQueued(null);
    if (
      queued.engine !== db.settings.engine ||
      JSON.stringify(pubInput()) !== JSON.stringify(queued.input)
    )
      return toast(
        "Профиль или помощник изменился. Запустите анализ тем заново",
      );
    void run("tags", queued.input, queued.success);
  }, [busy, queued, fareQueue]);
  async function run(mode, input, success, tripID = "") {
    if (
      mode === "trip" &&
      !input.assistant &&
      (busy || api.platform === "android")
    ) {
      if (requests.current.has(tripID)) return;
      requests.current.add(tripID);
      setRoutes([...requests.current]);
      try {
        const rows = await api.refreshTrip(input);
        success({ options: rows });
      } catch (e) {
        toast(fail(e));
      } finally {
        requests.current.delete(tripID);
        setRoutes([...requests.current]);
      }
      return;
    }
    if (mode === "trip" && input.assistant && busy === "Поиск объявлений") {
      if (fareQueue?.id === tripID) {
        setFareQueue(null);
        return;
      }
      if (fareQueue) return toast("В очереди уже есть другая поездка");
      const trip = db.entries.find((x) => x.id === tripID)?.trip;
      if (trip)
        setFareQueue({
          input,
          success,
          id: tripID,
          key: JSON.stringify(params(trip)),
          engine: db.settings.engine,
        });
      return;
    }
    if (mode === "tags" && busy) {
      if (busy === "Анализ публикаций") return;
      setQueued(queued ? null : { input, success, engine: db.settings.engine });
      return toast(
        queued
          ? "Анализ убран из очереди"
          : "Анализ тем начнётся после текущей задачи",
      );
    }
    if (busy) return toast("Дождитесь окончания задачи");
    const direct =
      (mode === "trip" && !input.assistant) ||
      (mode === "search" &&
        (input.group === "events" ||
          input.group === "mobility" ||
          (input.group === "funds" &&
            input.countries?.includes("RU") &&
            ["", "Все виды", "Гранты"].includes(input.type || "") &&
            ["", "Все уровни", "Федеральные"].includes(input.scope || "") &&
            !input.extra?.trim())));
    if (!direct && !db.settings.engine) {
      show("");
      go("settings");
      return toast("Выберите помощника");
    }
    if (!direct && mode !== "pull" && db.settings.engine === "qwen") {
      const available = await api.status();
      if (db.settings.engine === "qwen" && !available.qwen) {
        show("");
        go("settings");
        return toast("Скачайте Qwen или выберите ChatGPT");
      }
    }
    startTime(mode === "search" ? Date.now() : 0);
    live.current = new Set();
    initialIDs.current = new Set(db.entries.map((x) => x.id));
    setNewCount(0);
    setDetails("");
    setFound(0);
    job(
      {
        translate: "Перевод названия",
        tags: "Анализ публикаций",
        pull: "Загрузка модели",
        grant: "Подбор темы",
        talk: "Подбор темы доклада",
        search: "Поиск объявлений",
        trip: input.assistant
          ? "Ищу предложения с ценой на даты поездки"
          : "Расписание, цены и номера",
        chat: "Ответ помощника",
      }[mode],
    );
    info("");
    warn("");
    try {
      const r = await api.run({ mode, input, settings: db.settings });
      success(r);
      if (!["search", "tags", "trip"].includes(mode)) toast("Готово");
    } catch (e) {
      if (fail(e) === "Задача остановлена")
        toast(
          mode === "search"
            ? "Поиск остановлен. Результаты сохранены"
            : "Задача остановлена",
        );
      else warn(fail(e));
    } finally {
      job("");
      info("");
    }
  }
  const visibleTopics = currentEventTopics();
  function nav(k) {
    const [label, Icon] = pages[k];
    const n = data.entries.filter(
      (x) =>
        !x.dismissed &&
        !x.read &&
        (k === "visits"
          ? forVisitors(x)
          : x.group === k && eventIsVisible(x, visibleTopics)),
    ).length;
    return (
      <SidebarMenuItem key={k}>
        <SidebarMenuButton
          isActive={page === k}
          aria-current={page === k ? "page" : undefined}
          className={
            "nav " +
            (page === k ? "active" : "") +
            (k === "settings" && hasUpdate ? " hasRelease" : "")
          }
          onClick={() => {
            go(k);
            if (api.platform === "android" && innerWidth < 990) collapse(true);
            search("");
          }}
          title={label}
        >
          <Icon />
          <span>{label}</span>
          {k === "settings" && hasUpdate && (
            <small className="ml-auto" title="Доступно обновление">
              ↑ {updates.next.version}
            </small>
          )}
          {n > 0 && <small className="ml-auto">{n}</small>}
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }
  const selected = data.entries.find((x) => x.id === detail);
  const notices = (
    <>
      {busy && (
        <div className="notice">
          <LoaderCircle className="animate-spin" />
          <span className="processText">
            {status || busy}
            {searchStart > 0 && (
              <small>
                Найдено {found} · новых {newCount}
                {details && " · карточки " + details} ·{" "}
                <SearchTime start={searchStart} />
              </small>
            )}
          </span>
          {busy === "Загрузка модели" && (
            <progress max="100" value={status.match(/(\d+)\s*%/)?.[1]} />
          )}
          <button className="plain ml-auto" onClick={() => api.cancel()}>
            Отменить
          </button>
        </div>
      )}
      {error && (
        <div className="notice error">
          {error}
          <button className="plain ml-auto" onClick={() => warn("")}>
            <X />
          </button>
        </div>
      )}
    </>
  );
  return (
    <Context.Provider
      value={{
        firstSearch,
        go,
        open,
        busy,
        updates,
        routes,
        queuedTrip: fareQueue?.id,
        tagsQueued: !!queued,
        run,
        toast,
        notices,
        msg,
      }}
    >
      <div className={"frame " + (small ? "mini" : "")}>
        <nav>
          <div className="drag" />
          <SidebarHeader>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger
                className="workspaceName"
                data-slot="workspace"
                aria-label="Меню SciQuest"
              >
                <img alt="" src="./mark.png" width="23" height="23" />
                <span>SciQuest</span>
                <ChevronsUpDown className="ml-auto" />
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  className="workspaceMenu"
                  sideOffset={5}
                  collisionPadding={12}
                  align="start"
                >
                  <DropdownMenu.Label>
                    {data.profile.name || data.profile.latin || "SciQuest"}
                  </DropdownMenu.Label>
                  {["profile", "settings"].map((k) => {
                    const [label, Icon] = pages[k];
                    return (
                      <DropdownMenu.Item
                        key={k}
                        onSelect={() => {
                          go(k);
                          search("");
                          if (api.platform === "android" && innerWidth < 990)
                            collapse(true);
                        }}
                      >
                        <Icon />
                        {label}
                      </DropdownMenu.Item>
                    );
                  })}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
            <SidebarMenu>{groups[0].slice(1).map(nav)}</SidebarMenu>
          </SidebarHeader>
          <SidebarContent className="links">
            {groups.slice(1).map(([name, ...items]) => (
              <SidebarGroup key={name}>
                {small ? (
                  <SidebarMenu>{items.map(nav)}</SidebarMenu>
                ) : (
                  <Collapsible defaultOpen>
                    <SidebarGroupLabel asChild>
                      <CollapsibleTrigger className="navLabel">
                        {name}
                        <ChevronDown />
                      </CollapsibleTrigger>
                    </SidebarGroupLabel>
                    <CollapsibleContent>
                      <SidebarMenu>{items.map(nav)}</SidebarMenu>
                    </CollapsibleContent>
                  </Collapsible>
                )}
              </SidebarGroup>
            ))}
            {!small && data.entries.some((x) => x.star) && (
              <SidebarGroup>
                <SidebarGroupLabel>Закладки</SidebarGroupLabel>
                <SidebarMenu>
                  {data.entries
                    .filter((x) => x.star)
                    .slice(0, 4)
                    .map((x) => {
                      const Icon = pages[x.group]?.[1] || Bookmark;
                      return (
                        <SidebarMenuItem key={x.id}>
                          <SidebarMenuButton
                            className="nav shortcut"
                            title={displayTitle(x)}
                            onClick={() => {
                              if (
                                api.platform === "android" &&
                                innerWidth < 990
                              )
                                collapse(true);
                              open(x.id);
                            }}
                          >
                            <Icon />
                            <span>{displayTitle(x)}</span>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                </SidebarMenu>
              </SidebarGroup>
            )}
          </SidebarContent>
          <SidebarFooter className="bottom">
            <SidebarMenu>
              {nav("profile")}
              {nav("settings")}
            </SidebarMenu>
          </SidebarFooter>
        </nav>
        {api.platform === "android" && !small && (
          <button
            className="dismissNav"
            aria-label="Скрыть меню"
            onClick={() => collapse(true)}
          />
        )}
        <main>
          <header>
            <button
              aria-expanded={!small}
              title="Боковая панель"
              className={small && hasUpdate ? "plain hasRelease" : "plain"}
              onClick={() => collapse(!small)}
            >
              <PanelLeft />
            </button>
            <b>{pages[page][0]}</b>
            <div className="filter ml-auto">
              <Search />
              <input
                placeholder="Поиск по записям"
                value={find}
                id="find"
                onKeyDown={(e) => {
                  if (e.key === "Escape") search("");
                }}
                onChange={(e) => search(e.target.value)}
              />
              {find ? (
                <button className="plain" onClick={() => search("")}>
                  <X />
                </button>
              ) : (
                <kbd>⌘K</kbd>
              )}
            </div>
            <button
              className="plain"
              title="Добавить вручную ⌘N"
              onClick={() => {
                message("");
                create(true);
              }}
            >
              <Plus />
            </button>
          </header>

          {page !== "settings" &&
            hasUpdate &&
            updates.next.version !== hiddenRelease && (
              <div className="updateLine" role="status">
                <div className="row">
                  <Download />
                  <span>
                    Вышла новая версия <b>SciQuest {updates.next.version}</b>
                  </span>
                  <button
                    className="textlink ml-auto"
                    onClick={updates.download}
                    disabled={!!updates.busy}
                  >
                    {updates.busy || "Скачать обновление"}
                  </button>
                  <button
                    className="plain"
                    title="Скрыть до следующего запуска"
                    aria-label="Скрыть уведомление"
                    onClick={() => hideRelease(updates.next.version)}
                  >
                    <X />
                  </button>
                </div>
                {updates.message && <small>{updates.message}</small>}
              </div>
            )}
          <div className="scroll" key={find ? "filter" : page}>
            <div
              className={
                "page " +
                (page === "profile" || page === "settings" ? "narrow" : "")
              }
            >
              {notices}
              {find ? (
                <Rows
                  items={data.entries.filter((x) =>
                    [titleSearch(x), x.host, x.place, x.terms]
                      .join(" ")
                      .toLowerCase()
                      .includes(find.toLowerCase()),
                  )}
                  empty="Нет совпадений"
                />
              ) : (
                <>
                  {page !== "home" &&
                    page !== "trips" &&
                    page !== "visits" &&
                    !kinds.includes(page as Kind) && (
                      <h1 className="mb-5">{pages[page][0]}</h1>
                    )}
                  <Page page={page} />
                </>
              )}
            </div>
          </div>
        </main>
      </div>
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
      {selected && (
        <Detail tripTab={showTrip} item={selected} close={() => show("")} />
      )}
      {manual && <Manual close={() => create(false)} />}
      {db.welcome && <Welcome />}
    </Context.Provider>
  );
}
init()
  .then(() => createRoot(document.getElementById("root")!).render(<App />))
  .catch((e) => {
    document.body.textContent = fail(e);
  });
