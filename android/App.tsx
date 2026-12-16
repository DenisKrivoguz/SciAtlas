import { About } from "../src/About";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  CalendarDays,
  Landmark,
  Bookmark,
  CircleUserRound,
  ChevronLeft,
  Search,
  ExternalLink,
  SlidersHorizontal,
  ArrowUpCircle,
} from "lucide-react";
import { supplements } from "../desktop/search.cjs";
import { adapt } from "../desktop/adapter.cjs";
import { check } from "../desktop/releases.cjs";

const native = window.fetch.bind(window);
let ok = 0,
  failed = 0;
window.fetch = async (url, options = {}) => {
  const catalog = !String(url).startsWith("https://api.github.com/");
  try {
    const response = await native(
      "/request?url=" + encodeURIComponent(String(url)),
      { signal: options.signal },
    );
    if (catalog) {
      if (response.ok) ok++;
      else failed++;
    }
    return response;
  } catch (err) {
    if (catalog) failed++;
    throw err;
  }
};
const sections = {
  events: ["Конференции", CalendarDays],
  funds: ["Гранты", Landmark],
  saved: ["Сохранено", Bookmark],
  profile: ["Профиль", CircleUserRound],
};
const countries = {
  RU: "Россия",
  AM: "Армения",
  KZ: "Казахстан",
  CN: "Китай",
  UZ: "Узбекистан",
  VN: "Вьетнам",
  IN: "Индия",
  TH: "Таиланд",
  ID: "Индонезия",
  BY: "Беларусь",
};
function useLocal(key, initial) {
  const [value, set] = useState(
    () => JSON.parse(localStorage.getItem(key) || "null") ?? initial,
  );
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      alert("Не удалось сохранить изменения. Проверьте свободное место.");
    }
  }, [key, value]);
  return [value, set];
}
function date(s) {
  return s && Number.isFinite(Date.parse(s))
    ? new Date(s + "T12:00:00").toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";
}
const safe = (s) => /^https:\/\//.test(s || "");
function App() {
  const [page, go] = useState("events"),
    [open, show] = useState(""),
    [filters, expand] = useState(false),
    [query, type] = useState(""),
    [active, start] = useState(""),
    [msg, note] = useState("");
  const [rows, save] = useLocal("records", {}),
    [profile, edit] = useLocal("user", {}),
    [country, change] = useLocal("country", "RU");
  const [update, setUpdate] = useLocal("release", {}),
    [status, say] = useState("");
  const [year, setYear] = useLocal(
    "year",
    new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0),
  );
  const [topic, choose] = useState("");
  const [wide, setWide] = useState(innerWidth >= 710);
  useEffect(() => {
    const resize = () => setWide(innerWidth >= 710);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const item = rows[open],
    group = page === "funds" ? "funds" : "events";
  const newer = update.installed === __VERSION__ && update.next?.url;
  async function updates() {
    say("Проверка…");
    try {
      const next = await check(__VERSION__, "android.apk");
      setUpdate({ next, installed: __VERSION__, at: Date.now() });
      say(
        next?.missing
          ? "Сборка Android ещё не готова"
          : next
            ? ""
            : "Установлена последняя версия",
      );
    } catch {
      say("Не удалось проверить GitHub");
    }
  }
  useEffect(() => {
    if (profile.auto === false) return;
    const poll = () => {
      if (
        update.installed !== __VERSION__ ||
        Date.now() - update.at >= 86400000
      )
        updates();
    };
    poll();
    const timer = setInterval(poll, 3600000);
    return () => clearInterval(timer);
  }, [profile.auto, update.at]);
  useEffect(() => {
    const back = () => show("");
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  function modify(data) {
    save((old) => ({ ...old, [open]: { ...old[open], ...data } }));
  }
  const list = Object.values(rows)
    .filter((x) =>
      page === "saved"
        ? x.star || x.draft
        : x.group === group &&
          x.countryCode === (group === "funds" ? "RU" : country) &&
          String(x.date).startsWith(year) &&
          (!topic || x.tags?.includes(topic)),
    )
    .filter((x) =>
      [x.title, x.city, x.host, x.theme]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  async function search() {
    const input = {
      group,
      countries: [group === "funds" ? "RU" : country],
      topics: topic ? [topic] : [],
      from: year + "-01-01",
      to: year + "-12-31",
      type: group === "funds" ? "Гранты" : "Все форматы",
    };
    ok = failed = 0;
    start(group);
    note("");
    const found = new Set(),
      missed = [];
    try {
      const signal = AbortSignal.timeout(105000);
      await supplements(
        input,
        signal,
        (batch) => {
          const data = adapt({ items: batch }, input, {
            code: input.countries[0],
          });
          const valid = data.filter(
            (x) => x.title && safe(x.source) && (x.start || x.deadline),
          );
          for (const x of valid) {
            x.date = (group === "funds" ? x.deadline : x.start) || x.deadline;
            x.id = JSON.stringify([group, x.title, x.date]);
            found.add(x.id);
          }
          save((old) => {
            const next = { ...old };
            for (const x of valid) {
              const prev = old[x.id] || {};
              next[x.id] = {
                ...prev,
                ...x,
                group,
                tags: [
                  ...new Set([...(prev.tags || []), topic].filter(Boolean)),
                ],
              };
            }
            return next;
          });
        },
        missed,
      );
      note(
        !ok && failed
          ? "Нет связи с каталогами. Проверьте сеть."
          : (signal.aborted ? "Время истекло. " : "") +
              "Найдено · " +
              found.size +
              (missed.length
                ? " · Недоступны " + missed.join(", ")
                : failed
                  ? " · Часть источников недоступна"
                  : ""),
      );
    } catch {
      note("Проверьте подключение к сети и повторите поиск");
    } finally {
      start("");
    }
  }
  const catalog = page !== "profile";
  const detail = !!item;
  useEffect(() => {
    document.querySelector(".reader")?.scrollTo(0, 0);
  }, [open]);
  return (
    <div className={wide && catalog ? "split" : "single"}>
      {(!detail || wide) && (
        <div className="library">
          <header>
            {" "}
            <>
              <h1>{sections[page][0]}</h1>
              {["events", "funds"].includes(page) && (
                <button
                  aria-label="Фильтры"
                  className="right"
                  onClick={() => expand(!filters)}
                >
                  <SlidersHorizontal />
                </button>
              )}
            </>
          </header>
          {page === "profile" ? (
            <>
              {Object.entries({
                name: "Имя и фамилия",
                org: "Организация",
                topics: "Научные темы через запятую",
              }).map(([key, title]) => (
                <label key={key}>
                  {title}
                  <input
                    value={profile[key] || ""}
                    onChange={(e) =>
                      edit({ ...profile, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
              <section>
                <b>SciAtlas {__VERSION__}</b>
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={profile.auto !== false}
                    onChange={(e) =>
                      edit({ ...profile, auto: e.target.checked })
                    }
                  />
                  Проверять GitHub раз в сутки
                </label>
                <button onClick={updates}>Проверить обновления</button>
                {newer && (
                  <a href={newer}>
                    <ArrowUpCircle /> Скачать {update.next.version}
                  </a>
                )}
                <small>{status}</small>
              </section>
              <About />
            </>
          ) : (
            <>
              <div className="actions">
                <input
                  type="search"
                  placeholder="Поиск по списку"
                  value={query}
                  onChange={(e) => type(e.target.value)}
                />
                {page !== "saved" && (
                  <button
                    className="primary"
                    disabled={!!active}
                    onClick={search}
                  >
                    <Search />
                    {active === page ? "Поиск…" : "Найти"}
                  </button>
                )}
              </div>
              {page !== "saved" && (
                <>
                  <button className="summary" onClick={() => expand(!filters)}>
                    {countries[group === "funds" ? "RU" : country]} · {year}
                    {topic ? " · " + topic : ""}
                  </button>
                  {filters && (
                    <section>
                      {group === "events" && (
                        <label>
                          Страна
                          <select
                            value={country}
                            onChange={(e) => change(e.target.value)}
                          >
                            {Object.entries(countries).map(([code, c]) => (
                              <option key={code} value={code}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label>
                        Год
                        <select
                          value={year}
                          onChange={(e) => setYear(+e.target.value)}
                        >
                          {Array.from(
                            { length: 5 },
                            (_, i) => new Date().getFullYear() - 1 + i,
                          ).map((y) => (
                            <option key={y}>{y}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Тема
                        <select
                          value={topic}
                          onChange={(e) => choose(e.target.value)}
                        >
                          <option value="">Все темы</option>
                          {(profile.topics || "")
                            .split(",")
                            .map((x) => x.trim())
                            .filter(Boolean)
                            .map((t) => (
                              <option key={t}>{t}</option>
                            ))}
                        </select>
                      </label>
                      <button onClick={() => expand(false)}>Готово</button>
                    </section>
                  )}
                  <small role="status">{msg}</small>
                </>
              )}
              {list.map((x) => (
                <button
                  key={x.id}
                  className={"result" + (open === x.id ? " picked" : "")}
                  onClick={() => {
                    if (!open) history.pushState(null, "", "#detail");
                    show(x.id);
                    note("");
                  }}
                >
                  <small>
                    {date(x.date)}
                    {x.star ? " · ★" : ""}
                  </small>
                  <b>{x.title}</b>
                  <span>{x.city || x.host}</span>
                </button>
              ))}
              {!list.length && (
                <div className="empty">
                  {page === "saved"
                    ? "Здесь появятся закладки и черновики"
                    : query
                      ? "Нет совпадений"
                      : active
                        ? "Проверяем источники…"
                        : msg
                          ? ""
                          : "Чтобы обновить список, нажмите «Найти»"}
                </div>
              )}
            </>
          )}
        </div>
      )}
      {detail ? (
        <div className="reader">
          <header>
            <>
              <button aria-label="Назад" onClick={() => history.back()}>
                <ChevronLeft />
              </button>
              <b>{sections[item.group][0]}</b>
              <button
                aria-label="Сохранить"
                className="right"
                onClick={() => modify({ star: !item.star })}
              >
                <Bookmark fill={item.star ? "currentColor" : "none"} />
              </button>
            </>
          </header>{" "}
          <article>
            <h2>{item.title}</h2>
            <p>
              {[item.city || item.place, item.host].filter(Boolean).join(" · ")}
            </p>
            {Object.entries({
              Начало: date(item.start),
              Окончание: date(item.end),
              "Заявка до": date(item.deadline),
              "Тезисы до": date(item.abstractDue),
              Сумма: item.fees,
              Формат: item.attendance,
              Индексация: item.indexing,
              Условия: item.terms,
            }).map(([label, v]) =>
              v ? (
                <section key={label}>
                  <small>{label}</small>
                  {v}
                </section>
              ) : null,
            )}
            <a href={item.source}>
              Источник <ExternalLink />
            </a>
            {safe(item.apply) && (
              <a href={item.apply}>
                Форма заявки <ExternalLink />
              </a>
            )}
            <label>
              Черновик заявки
              <textarea
                rows={6}
                value={item.draft || ""}
                placeholder="Тема и тезисы"
                onChange={(e) => modify({ draft: e.target.value })}
              />
            </label>
            {item.draft && (
              <button
                onClick={() =>
                  navigator.clipboard
                    .writeText(
                      [profile.name, profile.org, item.draft]
                        .filter(Boolean)
                        .join("\n"),
                    )
                    .then(() => note("Скопировано"))
                    .catch(() => note("Выделите текст для копирования"))
                }
              >
                Скопировать заявку
              </button>
            )}
            {msg === "Скопировано" && <small>{msg}</small>}
          </article>
        </div>
      ) : wide && catalog ? (
        <aside>
          <Bookmark />
          <b>Карточка {page === "funds" ? "гранта" : "мероприятия"}</b>Выберите
          запись в списке
        </aside>
      ) : null}
      {(!item || wide) && (
        <nav>
          {Object.entries(sections).map(([key, [label, Icon]]) => (
            <button
              className={page === key ? "current" : ""}
              key={key}
              onClick={() => {
                if (open) {
                  history.back();
                  show("");
                }
                go(key);
                type("");
                expand(false);
                note("");
                choose("");
              }}
            >
              <Icon />
              {label}
              {key === "profile" && newer ? " ↑" : ""}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
