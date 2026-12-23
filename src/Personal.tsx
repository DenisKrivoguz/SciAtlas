import { Button } from "@/components/ui/button";
import { Updates } from "./Updates";
import { Metrics, Lookup } from "./Metrics";
import { Choice, areas, places, countries, nation, positions } from "./choices";
import { autoTags, mergeWorks } from "./model";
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
import { paperFile, pastedRinc } from "./paperImport";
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
    <div className="stack settingsPanel">
      <div className="grid grid-cols-2 gap-3">
        {[
          ["codex", "ChatGPT", mobile ? "Вход через браузер" : "Codex", Cloud],
          [
            "qwen",
            "Qwen",
            s?.activeQwen === "lite"
              ? "Qwen3 0.6B"
              : s?.activeQwen === "standard"
                ? mobile
                  ? "Qwen3 1.7B"
                  : "Qwen3 4B"
                : "На устройстве",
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
                Для запросов разрешите SciQuest использовать лимит тарифа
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
      {cfg.engine === "qwen" &&
        s &&
        (s.supported ? (
          <div className="qwenChoices">
            {[
              ["lite", "Облегчённая", "0.6B", "639 МБ"],
              [
                "standard",
                "Стандартная",
                mobile ? "1.7B" : "4B",
                mobile ? "1,83 ГБ" : "2,50 ГБ",
              ],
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
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!!busy}
                      aria-label={action + " Qwen3 " + model}
                      onClick={() =>
                        run("pull", { target: "qwen", variant }, refresh)
                      }
                    >
                      {action}
                    </Button>
                  )}
                </div>
              );
            })}
            {!mobile && !s.engineReady && (
              <small>
                При первой загрузке потребуется ещё{" "}
                {api.platform === "win32" ? "28" : "18"} МБ для запуска Qwen.
              </small>
            )}
          </div>
        ) : (
          <div>
            {mobile
              ? "Для Qwen нужен процессор ARM64"
              : "Для Qwen нужен Mac с Apple Silicon или Windows x64"}
          </div>
        ))}
      {!mobile && cfg.engine === "codex" && s && (
        <div className="row inset flex-wrap">
          <b>
            {s.login
              ? "Вход через ChatGPT выполнен"
              : s.codex
                ? "Codex установлен"
                : "Установите Codex"}
          </b>
          <div className="grow" />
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
          <h3>Конференции и гранты</h3>
          <Field
            label="Проверять объявления"
            value={cfg.refresh || "daily"}
            options={[
              ["daily", "Раз в сутки"],
              ["launch", "При запуске"],
              ["off", "Вручную"],
            ]}
            on={(v) => update("refresh", v)}
          />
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
          <Updates state={updates} />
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
  const sources = [
    ["eLIBRARY", "РИНЦ", "rinc"],
    ["Google Scholar", "Google Scholar", "scholar"],
    ["OpenAlex", "OpenAlex", "works"],
    ["orcid", "ORCID", "orcidProfile"],
  ];
  const [report, setReport] = useState<Record<string, string>>({});
  const [incoming, stage] = useState<any[]>([]);
  const importBox = useRef<HTMLDetailsElement>(null);
  function stageFile(rows) {
    const records = rows.filter((x) => x.title?.trim());
    if (!records.length)
      return toast("Названия работ не найдены. Проверьте файл.");
    const result = mergeWorks(records);
    const fresh = result.papers.slice(db.papers.length);
    stage(records);
    show(fresh);
    toast(
      "Новых работ · " +
        fresh.length +
        " · Совпадений · " +
        (records.length - fresh.length),
    );
    select("Публикации");
    requestAnimationFrame(() => {
      if (importBox.current) importBox.current.open = true;
    });
  }
  async function importFile(f: File) {
    try {
      stageFile(await paperFile(f));
    } catch (e) {
      toast(fail(e));
    }
  }
  function save(list: string[]) {
    const keep = new Set(list);
    const changes = mergeWorks(
      incoming.length
        ? incoming.filter(
            (x) =>
              keep.has(x.title.trim().replace(/\s+/g, " ").slice(0, 600)) ||
              db.papers.includes(x.title),
          )
        : list,
    );
    toast("Добавлено работ · " + (changes.papers.length - db.papers.length));
    patch({ ...changes, suggestions: [] });
    setText("");
    stage([]);
    show([]);
    if (importBox.current) importBox.current.open = false;
  }
  async function syncProfiles(only = "") {
    const calls = sources
      .filter(([key]) => (!only || key === only) && db.profile[key]?.trim())
      .map(([key, label, mode]) => ({
        key,
        label,
        mode,
        value: db.profile[key].trim(),
      }));
    if (!only && db.profile.orcid?.trim() && !db.profile.OpenAlex?.trim())
      calls.push({
        key: "OpenAlex",
        mode: "alexOrcid",
        value: db.profile.orcid.trim(),
        label: "OpenAlex",
      });
    if (!calls.length || loading) return;
    setLoading(true);
    setReport(Object.fromEntries(calls.map((x) => [x.key, "Загрузка…"])));
    const results = await Promise.allSettled(
      calls.map(({ mode, value }) => api.profile({ mode, value })),
    );
    const records: any[] = [],
      profile = { ...db.profile },
      metrics = { ...db.metrics },
      messages = {};
    for (const [i, result] of results.entries()) {
      const { key, label, value, mode } = calls[i];
      if (
        mode === "alexOrcid"
          ? db.profile.orcid?.trim() !== value || db.profile.OpenAlex?.trim()
          : db.profile[key]?.trim() !== value
      ) {
        messages[key] = "Профиль изменён. Повторите.";
        continue;
      }
      if (result.status === "rejected") {
        messages[key] = fail(result.reason);
        continue;
      }
      const { papers, stats, partial, records: meta } = result.value;
      if (mode === "alexOrcid" && stats.id)
        profile.OpenAlex = "https://openalex.org/" + stats.id;
      if (result.value.linked)
        for (const k of ["eLIBRARY", "Google Scholar", "OpenAlex"])
          if (!profile[k] && result.value.linked[k])
            profile[k] = result.value.linked[k];
      records.push(
        ...(meta || papers.map((title) => ({ title, source: label }))),
      );
      if (["Google Scholar", "OpenAlex"].includes(stats?.source))
        metrics[stats.source] = stats;
      messages[key] =
        (partial ? "Часть списка · " : "Работ · ") + papers.length;
    }
    const changes = mergeWorks(records),
      n = changes.papers.length - db.papers.length;
    if (results.some((r) => r.status === "fulfilled"))
      patch({
        ...changes,
        profile,
        metrics,
        suggestions: n ? [] : db.suggestions,
      });
    setReport(messages);
    setLoading(false);
    if (records.length)
      toast("Добавлено · " + n + " · Совпадений · " + (records.length - n));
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
            <div className="col-span-full">
              {field("name", "Фамилия, имя, отчество")}
            </div>
            <div className="field roleList">
              <span>Статус</span>
              <div role="group" aria-label="Статус">
                {roles.map((role) => {
                  const selected = (db.profile.status || "")
                    .split(", ")
                    .filter(Boolean);
                  const on = selected.includes(role);
                  return (
                    <button
                      key={role}
                      aria-pressed={on}
                      className={on ? "chip selected" : "chip"}
                      onClick={() =>
                        patch({
                          profile: {
                            ...db.profile,
                            status: (on
                              ? selected.filter((s) => s !== role)
                              : [...selected, role]
                            ).join(", "),
                          },
                        })
                      }
                    >
                      {on && <Check />}
                      {role}
                    </button>
                  );
                })}
              </div>
            </div>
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
      <input
        hidden
        ref={file}
        type="file"
        accept=".csv,.ris,.txt,.bib,.html,.htm"
        onChange={(e) => {
          if (e.target.files?.[0]) importFile(e.target.files[0]);
          e.target.value = "";
        }}
      />
      {tab === "Профили" && (
        <>
          <Lookup
            hideRefresh
            onDone={(s) => {
              pick(s);
              select("Показатели");
            }}
          />
          <div className="sourceList">
            <div className="row flex-wrap">
              <h3 className="grow">Источники публикаций</h3>
              <button
                className="primary"
                disabled={
                  loading || !sources.some(([key]) => db.profile[key]?.trim())
                }
                onClick={() => syncProfiles()}
              >
                <RefreshCw />
                Обновить все
              </button>
            </div>
            {sources.map(([key, label]) => (
              <div key={key} className="sourceItem">
                <div className="row">
                  <Field
                    label={label}
                    placeholder={
                      key === "eLIBRARY"
                        ? "AuthorID или ссылка eLIBRARY"
                        : key === "orcid"
                          ? "Номер или ссылка"
                          : "ID или ссылка"
                    }
                    value={db.profile[key]}
                    on={(v) => {
                      patch({ profile: { ...db.profile, [key]: v } });
                      setReport({ ...report, [key]: "" });
                    }}
                  />
                  <button
                    disabled={loading || !db.profile[key]?.trim()}
                    title={"Загрузить из " + label}
                    aria-label={"Загрузить публикации · " + label}
                    onClick={() => syncProfiles(key)}
                  >
                    <RefreshCw />
                  </button>
                </div>
                {report[key] && <small role="status">{report[key]}</small>}
              </div>
            ))}
            <button className="textlink" onClick={() => file.current?.click()}>
              <Upload />
              Импорт из файла
            </button>
          </div>
          {["Scopus", "ResearchGate", "CoLab", "GitHub"].map((k) => (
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
          <details ref={importBox}>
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
                HTML РИНЦ, CSV, RIS, BibTeX или TXT
              </button>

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
                    <button
                      onClick={() => {
                        stage([]);
                        show([]);
                      }}
                    >
                      Отмена
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <Field
                    area
                    label="Названия статей, по одному в строке"
                    onPaste={(e) => {
                      const html = e.clipboardData.getData("text/html");
                      if (!html || html.length > 8000000) return;
                      const rows = pastedRinc(html);
                      if (rows.length) {
                        e.preventDefault();
                        stageFile(rows);
                      }
                    }}
                    value={text}
                    on={setText}
                  />
                  <button
                    disabled={!text.trim()}
                    onClick={() => {
                      stage([]);
                      const result = mergeWorks(text.split("\n"));
                      patch({ ...result, suggestions: [] });
                      setText("");
                      if (importBox.current) importBox.current.open = false;
                    }}
                  >
                    Добавить в список
                  </button>
                </>
              )}
            </div>
          </details>
          <div className="row flex-wrap">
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
                <span>
                  {v}
                  {!!db.paperMeta?.[v]?.sources.length && (
                    <small className="block">
                      {db.paperMeta[v].sources.join(" · ")}
                    </small>
                  )}
                </span>
                <button
                  title="Удалить из списка"
                  className="plain ml-auto"
                  onClick={() =>
                    patch({
                      papers: db.papers.filter((x) => x !== v),
                      paperMeta: Object.fromEntries(
                        Object.entries(db.paperMeta || {}).filter(
                          ([title]) => title !== v,
                        ),
                      ),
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
