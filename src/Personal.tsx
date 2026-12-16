import { About } from "./About";
import { Updates } from "./Updates";
import { Metrics, Lookup } from "./Metrics";
import { Choice, areas, places, countries, nation, positions } from "./choices";
import { autoTags, mergeTitles } from "./model";
import React, { useState, useRef, useEffect } from "react";
import { api, db, patch, fail, id, pubInput, region } from "./model";
import { Field, Link, Tags, useUI } from "./ui";
import {
  Plus,
  Trash2,
  Check,
  Upload,
  RefreshCw,
  Sparkles,
  Cloud,
  Cpu,
  Building2,
  X,
} from "lucide-react";
import Papa from "papaparse";
export const roles = [
  "Студент",
  "Бакалавр",
  "Магистрант",
  "Аспирант",
  "Молодой учёный",
  "Учёный",
  "Преподаватель",
];
export function Settings({ compact = false }) {
  const { run, toast, busy, updates } = useUI(),
    [s, set] = useState<any>(null);
  const mobile = api.platform === "android";
  const [auth, setAuth] = useState(false),
    [problem, problemSet] = useState("");
  async function connect(action) {
    setAuth(true);
    problemSet("");
    try {
      await action();
      if (
        action === api.login &&
        (await api.status()).login &&
        !localStorage.getItem("usedPlan")
      ) {
        alert(
          "Запросы к ChatGPT используют лимит вашего тарифа. Управлять расходом можно в настройках ChatGPT.",
        );
        localStorage.setItem("usedPlan", "1");
      }
    } catch (e) {
      problemSet(fail(e));
    } finally {
      await refresh();
      setAuth(false);
    }
  }
  const cfg = db.settings,
    update = (key, v) => patch({ settings: { ...db.settings, [key]: v } });
  const refresh = () => api.status().then(set);
  useEffect(() => {
    refresh();
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    const t = setInterval(() => {
      if (db.settings.engine === "codex" && !s?.login) refresh();
    }, 5000);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [busy, s?.login]);
  return (
    <div className="stack">
      <div className="grid grid-cols-2 gap-3">
        {[
          ["codex", "ChatGPT", mobile ? "Вход через браузер" : "Codex", Cloud],
          [
            "qwen",
            "Qwen",
            mobile
              ? s?.activeQwen
                ? s.activeQwen === "lite"
                  ? "Qwen3 0.6B"
                  : "Qwen3 1.7B"
                : "На устройстве"
              : "Qwen3 4B",
            Cpu,
          ],
        ].map(([k, title, hint, Icon]: any) => (
          <button
            key={k}
            className={"provider " + (cfg.engine === k ? "active" : "")}
            aria-pressed={cfg.engine === k}
            onClick={() => update("engine", k)}
          >
            <Icon />
            <span>
              <b>{title}</b>
              <small>{hint}</small>
            </span>
            {cfg.engine === k && <Check className="ml-auto" />}
          </button>
        ))}
      </div>

      {mobile && cfg.engine === "codex" && s && (
        <>
          <div className="row flex-wrap">
            {s.login && <b>{s.email || "ChatGPT"} · тариф ChatGPT</b>}
            {auth ? (
              <button onClick={() => api.cancelLogin()}>Отменить вход</button>
            ) : (
              <>
                <button
                  className={s.login ? "" : "primary"}
                  data-oai-siwc-button=""
                  onClick={() => connect(api.login)}
                >
                  {s.login ? "Войти повторно" : "Продолжить с ChatGPT"}
                </button>
                {s.login && (
                  <button onClick={() => connect(api.logout)}>Выйти</button>
                )}
              </>
            )}
          </div>
          {s.login && s.models?.length > 0 && (
            <Field
              label="Модель ChatGPT"
              value={s.selected}
              options={s.models.map((m) => [m.id, m.title])}
              on={(id) => connect(() => api.chooseModel(id))}
            />
          )}
          <div className="row flex-wrap">
            {!s.login && (
              <small>
                Для запросов разрешите SciAtlas использовать лимит тарифа
                ChatGPT.
              </small>
            )}
            <Link url="https://chatgpt.com/#settings/Usage">
              Управление лимитом
            </Link>
          </div>
          {problem && <div role="alert">{problem}</div>}
        </>
      )}
      {mobile &&
        cfg.engine === "qwen" &&
        s &&
        (s.supported ? (
          <div className="qwenChoices">
            {[
              ["lite", "Облегчённая", "0.6B", "639 МБ"],
              ["standard", "Стандартная", "1.7B", "1,83 ГБ"],
            ].map(([variant, title, model, size]) => {
              const active = s.activeQwen === variant;
              const action = s[variant]
                ? "Выбрать"
                : s[variant + "Partial"]
                  ? "Продолжить"
                  : "Скачать";
              return (
                <div key={variant} className="row">
                  <div className="grow">
                    <b>{title}</b>
                    <small>
                      Qwen3 {model} · {size}
                    </small>
                  </div>
                  {active ? (
                    <span className="row">
                      <Check />
                      Выбрана
                    </span>
                  ) : (
                    <button
                      disabled={!!busy}
                      aria-label={action + " Qwen3 " + model}
                      onClick={() =>
                        run("pull", { target: "qwen", variant }, refresh)
                      }
                    >
                      {action}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div>Для Qwen нужен процессор ARM64</div>
        ))}
      {!mobile && cfg.engine && s && (
        <div className="row inset flex-wrap">
          <b>
            {cfg.engine === "qwen"
              ? s.qwen
                ? "Qwen готова к работе"
                : s.partial
                  ? "Загрузка приостановлена"
                  : "Qwen3 4B"
              : s.login
                ? "Вход через ChatGPT выполнен"
                : s.codex
                  ? "Codex установлен"
                  : "Установите Codex"}
          </b>
          <div className="grow" />
          {cfg.engine === "qwen" && !s.qwen && (
            <button
              className="primary"
              disabled={!!busy}
              onClick={() => run("pull", { target: "qwen" }, refresh)}
            >
              {s.partial ? "Продолжить загрузку" : "Скачать Qwen · 2,52 ГБ"}
            </button>
          )}
          {cfg.engine === "codex" && !s.codex && (
            <button
              className="primary"
              disabled={!!busy}
              onClick={() => run("pull", { target: "codex" }, refresh)}
            >
              Установить Codex · {api.platform === "win32" ? 136 : 118} МБ
            </button>
          )}
          {cfg.engine === "codex" && s.codex && !s.login && (
            <button className="primary" onClick={() => api.login()}>
              Войти через ChatGPT
            </button>
          )}
          <button title="Проверить" className="plain" onClick={refresh}>
            <RefreshCw />
          </button>
        </div>
      )}
      {!compact && (
        <>
          <h3>Конференции</h3>
          <Field
            label="Обновление открытых календарей"
            value={cfg.refresh || "daily"}
            options={[
              ["daily", "Раз в сутки"],
              ["launch", "При запуске"],
              ["off", "Вручную"],
            ]}
            on={(v) => update("refresh", v)}
          />
          <Updates state={updates} />
          <h3>Оформление и данные</h3>
          <Field
            label="Тема"
            options={[
              ["system", "Как в системе"],
              ["light", "Светлая"],
              ["dark", "Тёмная"],
            ]}
            value={cfg.theme}
            on={(v) => {
              api.theme(v);
              update("theme", v);
            }}
          />
          <div className="row">
            <button
              onClick={async () => {
                if (
                  await api.export({
                    text: JSON.stringify(db, null, 2),
                    ext: "json",
                  })
                )
                  toast("Копия сохранена");
              }}
            >
              Экспорт данных…
            </button>
            <button onClick={() => patch({ welcome: true })}>
              Первый запуск
            </button>
          </div>
          <About open={(url) => api.open(url)} />
        </>
      )}
    </div>
  );
}
function Regions() {
  const [name, setName] = useState(""),
    [area, setArea] = useState(""),
    [role, setRole] = useState("");
  function add() {
    if (!name.trim() && !area.trim()) return;
    const uid = id();
    patch({
      orgs: [
        ...db.orgs,
        { id: uid, name: name.trim(), region: area.trim(), role },
      ],
      primary: db.orgs.length ? db.primary : uid,
    });
    setName("");
    setArea("");
    setRole("");
  }
  return (
    <div className="stack">
      <div className="grid grid-cols-2 gap-3">
        <Choice
          items={areas}
          label="Регион проживания"
          value={db.profile.home}
          on={(home) => patch({ profile: { ...db.profile, home } })}
        />
        <Field
          label="Регион поиска по умолчанию"
          value={db.primary}
          on={(primary) => patch({ primary })}
          options={[
            ["", db.profile.home || "По месту жительства"],
            ...db.orgs.map((o) => [
              o.id,
              [o.region, o.name].filter(Boolean).join(" · "),
            ]),
          ]}
        />
      </div>
      <div className="stack inset">
        <div className="row">
          <Building2 />
          <b>Работа и учёба</b>
          <small className="ml-auto">Для заявок и региональных конкурсов</small>
        </div>
        {db.orgs.map((o) => (
          <div key={o.id} className="row org">
            {["name", "region", "role"].map((k, i) => (
              <Choice
                org={k === "name"}
                items={k === "region" ? areas : positions}
                key={k}
                aria-label={["Организация", "Регион", "Роль"][i]}
                value={o[k]}
                on={(v) =>
                  patch({
                    orgs: db.orgs.map((x) =>
                      x.id === o.id ? { ...x, [k]: v } : x,
                    ),
                  })
                }
              />
            ))}
            <button
              className="plain"
              title="Удалить организацию"
              onClick={() =>
                patch({
                  orgs: db.orgs.filter((x) => o.id !== x.id),
                  primary: db.primary === o.id ? "" : db.primary,
                })
              }
            >
              <Trash2 />
            </button>
          </div>
        ))}
        <div className="row org">
          <Choice org placeholder="Организация" value={name} on={setName} />
          <Choice
            items={areas}
            placeholder="Регион"
            value={area}
            on={setArea}
          />
          <Choice
            items={positions}
            placeholder="Должность"
            value={role}
            on={setRole}
          />
          <button
            id="save-affiliation"
            title="Добавить организацию"
            disabled={!name.trim() && !area.trim()}
            aria-label="Добавить организацию"
            onClick={add}
          >
            <Plus />
          </button>
        </div>
      </div>
    </div>
  );
}
export function Profile({ compact = false }) {
  const { run, toast, busy, tagsQueued } = useUI();
  const [query, filter] = useState(""),
    [alphabetical, sort] = useState(false);
  const papers = db.papers
    .map((title, i) => ({ title, i }))
    .filter(({ title }) =>
      title.toLowerCase().includes(query.trim().toLowerCase()),
    );
  if (alphabetical) papers.sort((a, b) => a.title.localeCompare(b.title, "ru"));
  const [source, pick] = useState("");
  const [tab, select] = useState(compact ? "О себе" : "Показатели"),
    [preview, show] = useState<string[]>([]),
    [text, setText] = useState(""),
    [loading, setLoading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  function choice(k, label, items) {
    return (
      <Choice
        items={items}
        label={label}
        value={db.profile[k]}
        on={(v) => patch({ profile: { ...db.profile, [k]: v } })}
      />
    );
  }
  function field(k, label) {
    return (
      <Field
        key={k}
        label={label}
        value={db.profile[k]}
        on={(v) => patch({ profile: { ...db.profile, [k]: v } })}
      />
    );
  }
  async function importFile(f: File) {
    if (!f || f.size > 8000000) return toast("Выберите текстовый файл до 8 МБ");
    const raw = await f.text();
    if (/\.bib$/i.test(f.name))
      show(
        [
          ...raw.matchAll(
            /(?:^|[\s,])title\s*=\s*[{"](.+?)["}]\s*(?:,|\n|$)/gim,
          ),
        ].map((x) => x[1].replace(/[{}]/g, "")),
      );
    else if (/\.csv$/i.test(f.name)) {
      const rows = Papa.parse<string[]>(raw, { skipEmptyLines: true }).data;
      const i = rows[0]?.findIndex((x) =>
        /^(title|название|заглавие|название статьи)$/i.test(x.trim()),
      );
      if (i == null || i < 0)
        return toast("Нужен столбец Title или «Название»");
      show(
        rows
          .slice(1)
          .map((row) => row[i])
          .filter(Boolean),
      );
    } else show(raw.split("\n").filter(Boolean));
  }
  async function orcid() {
    setLoading(true);
    try {
      const rows = await api.orcid(
        (db.profile.orcid || "").trim().split("/").pop(),
      );
      if (rows.length) save(rows);
      if (!rows.length) toast("Нет открытых публикаций");
    } catch (e) {
      toast(fail(e));
    } finally {
      setLoading(false);
    }
  }
  function save(list: string[]) {
    const papers = mergeTitles(list);
    toast("Добавлено работ · " + (papers.length - db.papers.length));
    patch({ papers, suggestions: [] });
    setText("");
    if (file.current) file.current.closest("details")?.removeAttribute("open");
    show([]);
  }
  const interests = (
    <>
      <div>
        <h4>По публикациям · {autoTags().length}</h4>
        <div className="row flex-wrap">
          {autoTags().map((t) => (
            <button
              key={t}
              className="chip selected"
              onClick={() =>
                patch({ ignoredTopics: [...(db.ignoredTopics || []), t] })
              }
            >
              {t}
              <X />
            </button>
          ))}
          {!!db.ignoredTopics?.length && (
            <button
              className="textlink"
              onClick={() => patch({ ignoredTopics: [] })}
            >
              Вернуть скрытые
            </button>
          )}
          {!autoTags().length && (
            <button onClick={() => select("Публикации")}>Мои публикации</button>
          )}
        </div>
      </div>
      {db.papers.length > 0 && (
        <div className="stack">
          <button
            className="self-start"
            disabled={busy === "Анализ публикаций"}
            onClick={() =>
              run("tags", pubInput(), (r) => {
                const existing = new Set(
                  [
                    ...autoTags(),
                    ...(db.ignoredTopics || []),
                    ...Object.values(db.tags).flat(),
                  ].map((t) => t.toLowerCase()),
                );
                const suggestions = r.tags
                  .map((t) => ({
                    ...t,
                    label: t.label.trim().replace(/\s+/g, " "),
                  }))
                  .filter((t) => {
                    const key = t.label.toLowerCase();
                    if (!key || existing.has(key)) return false;
                    existing.add(key);
                    return true;
                  })
                  .slice(0, 10);
                patch({ suggestions });
                toast(
                  suggestions.length
                    ? "Новые темы · " + suggestions.length
                    : "Дополнительных тем нет",
                );
              })
            }
          >
            <Sparkles />
            {busy === "Анализ публикаций"
              ? "Анализ публикаций…"
              : tagsQueued
                ? "Отменить анализ в очереди"
                : busy
                  ? "Найти темы с ИИ после текущей задачи"
                  : db.suggestions.length
                    ? "Обновить предложения ИИ"
                    : "Найти дополнительные темы с ИИ"}
          </button>
          {db.suggestions.length > 0 && (
            <div className="ideas" role="group" aria-label="Предложения ИИ">
              {db.suggestions.map((v, i) => {
                const remove = () =>
                  db.suggestions.filter((_, index) => index !== i);
                return (
                  <span key={v.label + i} className="idea">
                    <button
                      title={"Добавить в мои исследования · " + v.label}
                      onClick={() =>
                        patch({
                          tags: {
                            ...db.tags,
                            research: [
                              ...new Set([...db.tags.research, v.label]),
                            ],
                          },
                          suggestions: remove(),
                        })
                      }
                    >
                      <Plus />
                      {v.label}
                    </button>
                    <button
                      aria-label={"Убрать предложение " + v.label}
                      title="Убрать"
                      onClick={() => patch({ suggestions: remove() })}
                    >
                      <X />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
      {Object.entries({
        research: "Мои исследования",
        current: "Текущие интересы",
        future: "Хочу развивать",
      }).map(([k, label]) => (
        <div key={k}>
          <h4>{label}</h4>
          <Tags
            values={db.tags[k]}
            on={(v) => patch({ tags: { ...db.tags, [k]: v } })}
          />
        </div>
      ))}
    </>
  );
  return (
    <div className="stack">
      {!compact && (
        <div className="segments">
          {["Показатели", "О себе", "Профили", "Публикации", "Темы"].map(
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
      {tab === "Показатели" && <Metrics select={select} preferred={source} />}
      {tab === "О себе" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            {field("name", "Фамилия, имя, отчество")}
            <Field
              label="Статус"
              options={[["", "Не выбран"], ...roles]}
              value={db.profile.status}
              on={(status) => patch({ profile: { ...db.profile, status } })}
            />
            {!compact && (
              <>
                {field("latin", "Имя и фамилия по-английски")}
                {field("email", "Электронная почта")}
                {choice("degree", "Учёная степень", [
                  "Нет",
                  "Кандидат наук",
                  "Доктор наук",
                  "PhD",
                  ...[
                    "географических",
                    "технических",
                    "биологических",
                    "физико-математических",
                    "химических",
                    "геолого-минералогических",
                    "сельскохозяйственных",
                    "медицинских",
                    "экономических",
                    "исторических",
                    "педагогических",
                    "филологических",
                    "юридических",
                    "психологических",
                    "социологических",
                    "философских",
                    "политических",
                  ].flatMap((x) => [
                    "Кандидат " + x + " наук",
                    "Доктор " + x + " наук",
                  ]),
                ])}
                {choice("rank", "Учёное звание", [
                  "Нет",
                  "Доцент",
                  "Профессор",
                  "Член-корреспондент",
                  "Академик",
                ])}
                {choice("city", "Город", places)}
                <Field
                  label="Страна"
                  value={db.profile.country}
                  options={Array.from(
                    new Set(
                      [
                        "Россия",
                        ...countries.map(nation),
                        db.profile.country,
                      ].filter(Boolean),
                    ),
                  )}
                  on={(country) =>
                    patch({ profile: { ...db.profile, country } })
                  }
                />
                <div className="col-span-2">
                  <h4>Языки</h4>
                  <div className="row flex-wrap">
                    {(db.profile.languages || "")
                      .split(", ")
                      .filter(Boolean)
                      .map((l) => (
                        <button
                          key={l}
                          className="chip selected"
                          onClick={() =>
                            patch({
                              profile: {
                                ...db.profile,
                                languages: db.profile.languages
                                  .split(", ")
                                  .filter((t) => t !== l)
                                  .join(", "),
                              },
                            })
                          }
                        >
                          {l}
                          <X />
                        </button>
                      ))}
                    <Field
                      aria-label="Добавить язык"
                      options={[
                        "Добавить язык…",
                        ..."Русский Английский Китайский Немецкий Испанский Французский Арабский Вьетнамский Японский Итальянский Турецкий Португальский Армянский Казахский Белорусский Узбекский Украинский Польский Индонезийский Тайский Корейский Хинди".split(
                          " ",
                        ),
                      ]}
                      value="Добавить язык…"
                      on={(v) => {
                        if (v !== "Добавить язык…")
                          patch({
                            profile: {
                              ...db.profile,
                              languages: [
                                ...new Set([
                                  ...(db.profile.languages || "")
                                    .split(", ")
                                    .filter(Boolean),
                                  v,
                                ]),
                              ].join(", "),
                            },
                          });
                      }}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
          <Regions />
          {!compact && (
            <button
              className="primary self-start"
              onClick={() => {
                document.getElementById("save-affiliation")?.click();
                select("Профили");
              }}
            >
              Перейти к поиску автора
            </button>
          )}
        </>
      )}
      {tab === "Профили" && (
        <>
          <Lookup
            onDone={(s) => {
              pick(s);
              select("Показатели");
            }}
          />
          {field("Google Scholar", "Google Scholar · ID или ссылка")}
          {field("orcid", "ORCID · номер или ссылка")}
          <button
            disabled={loading || !db.profile.orcid}
            onClick={async () => {
              await orcid();
              select("Публикации");
            }}
          >
            Получить публикации ORCID
          </button>
          {[
            "Scopus",
            "eLIBRARY",
            "ResearchGate",
            "CoLab",
            "OpenAlex",
            "GitHub",
          ].map((k) => (
            <div key={k} className="row">
              {field(k, k)}
              {db.profile[k]?.startsWith("http") && (
                <Link url={db.profile[k]}>Открыть</Link>
              )}
            </div>
          ))}
        </>
      )}
      {tab === "Темы" && interests}
      {tab === "Публикации" && (
        <>
          <div className="row">
            <button
              onClick={() => select("Профили")}
              className="self-start primary"
            >
              Загрузить из профиля
            </button>
            {!!db.papers.length && (
              <button className="plain" onClick={() => select("Темы")}>
                Темы по публикациям · {autoTags().length}
              </button>
            )}
          </div>
          <details>
            <summary>Добавить вручную</summary>
            <div className="stack pt-3">
              <button
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  importFile(e.dataTransfer.files[0]);
                }}
                onClick={() => file.current?.click()}
              >
                <Upload />
                Выбрать CSV, BibTeX или TXT
              </button>
              <input
                hidden
                ref={file}
                type="file"
                accept=".csv,.txt,.bib"
                onChange={(e) => {
                  if (e.target.files?.[0]) importFile(e.target.files[0]);
                  e.target.value = "";
                }}
              />
              {loading && <p>Запрашиваю открытые работы…</p>}
              {preview.length > 0 ? (
                <div className="inset stack">
                  <b>Найдено · {preview.length}</b>
                  <div className="max-h-44 overflow-auto">
                    {preview.map((v, i) => (
                      <label className="check" key={i}>
                        <input
                          type="checkbox"
                          checked={!!v}
                          onChange={() =>
                            show(preview.filter((_, j) => i !== j))
                          }
                        />
                        {v}
                      </label>
                    ))}
                  </div>
                  <div className="row">
                    <button className="primary" onClick={() => save(preview)}>
                      Добавить выбранные
                    </button>
                    <button onClick={() => show([])}>Отмена</button>
                  </div>
                </div>
              ) : (
                <>
                  <Field
                    area
                    label="Названия статей, по одному в строке"
                    value={text}
                    on={setText}
                  />
                  <button
                    disabled={!text.trim()}
                    onClick={() => save(text.split("\n"))}
                  >
                    Добавить в список
                  </button>
                </>
              )}
            </div>
          </details>
          <div className="row">
            <h3>Мои работы · {db.papers.length}</h3>
            <input
              type="search"
              className="ml-auto"
              style={{ width: 210 }}
              placeholder="Поиск по названию"
              value={query}
              onChange={(e) => filter(e.target.value)}
            />
            <button onClick={() => sort(!alphabetical)}>
              {alphabetical ? "По добавлению" : "По алфавиту"}
            </button>
          </div>
          <div className="papers">
            {papers.map(({ title: v, i }) => (
              <div key={i} className="paperRow">
                <small>{i + 1}</small>
                <span>{v}</span>
                <button
                  title="Удалить из списка"
                  className="plain ml-auto"
                  onClick={() =>
                    patch({
                      papers: db.papers.filter((x) => x !== v),
                      suggestions: [],
                    })
                  }
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            {query && !papers.length && <p>Совпадений нет</p>}
          </div>
        </>
      )}
    </div>
  );
}
