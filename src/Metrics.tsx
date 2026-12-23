import React, { useState } from "react";
import { api, db, patch, mergeWorks, fail, allTags } from "./model";
import { Field, Link, useUI } from "./ui";
import { Search, RefreshCw, X, ArrowRight } from "lucide-react";
const cols = ["Работы", "Цитирования", "h-индекс", "i10-индекс"];
const fmt = (x: any) => (x == null ? "—" : Number(x).toLocaleString("ru-RU"));
const values = (m) => [m.count, m.citations, m.h, m.i10];
function Graph({ years }) {
  const [hover, set] = useState<any>(null);
  if (!years?.length) return null;
  const first = years[0].year,
    last = years.at(-1).year;
  const max = Math.max(1, ...years.map((y) => y.citations)),
    step = Math.ceil(max / 4);
  const x = (n) =>
      first === last ? 355 : 52 + (610 * (n - first)) / (last - first),
    y = (n) => 153 - (132 * n) / (step * 4);
  return (
    <section>
      <div className="row">
        <h3>Цитирования по годам</h3>
        <span className="ml-auto">
          {hover ? hover.year + " · " + fmt(hover.citations) : ""}
        </span>
      </div>
      <svg
        role="img"
        aria-label="Цитирования по годам"
        className="w-full"
        viewBox="0 0 690 185"
        onMouseLeave={() => set(null)}
      >
        {[0, 1, 2, 3, 4].map((t) => (
          <g key={t}>
            <path
              stroke="var(--grid)"
              strokeWidth=".7"
              strokeDasharray="2 4"
              d={"M52 " + y(t * step) + "h610"}
            />
            <text
              x="44"
              y={y(t * step) + 4}
              fontSize="11"
              fill="currentColor"
              textAnchor="end"
            >
              {fmt(t * step)}
            </text>
          </g>
        ))}
        {Array.from({ length: last - first + 1 }, (_, i) => first + i).map(
          (t, i) => (
            <g key={t}>
              <path
                stroke="var(--grid)"
                strokeWidth=".7"
                strokeDasharray="2 4"
                d={"M" + x(t) + " 21v132"}
              />
              {(i % Math.ceil((last - first + 1) / 13) === 0 || t === last) && (
                <text
                  x={x(t)}
                  y="173"
                  fontSize="11"
                  fill="currentColor"
                  textAnchor="middle"
                >
                  {t}
                </text>
              )}
            </g>
          ),
        )}
        <path
          d="M52 18V153H662"
          stroke="var(--sub)"
          strokeWidth=".8"
          fill="none"
        />
        <path
          d={years
            .map(
              (t, i) =>
                (years[i - 1]?.year === t.year - 1 ? "L" : "M") +
                x(t.year) +
                " " +
                y(t.citations),
            )
            .join(" ")}
          stroke="var(--blue)"
          strokeWidth="1.7"
          fill="none"
        />
        {years.map((t) => (
          <g key={t.year} onMouseEnter={() => set(t)}>
            <circle
              cx={x(t.year)}
              cy={y(t.citations)}
              r={hover === t ? 4.7 : 3}
              fill="white"
              stroke="var(--blue)"
              strokeWidth="1.6"
            />
            <rect
              x={x(t.year) - 12}
              y="10"
              width="24"
              height="148"
              fill="transparent"
            >
              <title>
                {t.year} · {fmt(t.citations)}
              </title>
            </rect>
          </g>
        ))}
      </svg>
    </section>
  );
}
export function Lookup({
  hideRefresh = false,
  peer = false,
  compact = false,
  onDone = () => {},
  onBusy,
}: any) {
  const { toast } = useUI();
  const [q, set] = useState(
      peer
        ? ""
        : db.profile.OpenAlex ||
            db.profile.orcid?.trim().replace(/\/$/, "") ||
            db.profile.latin ||
            db.profile.name ||
            "",
    ),
    [found, show] = useState<any[]>([]),
    [busy, wait] = useState(""),
    [error, warn] = useState("");
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function action(fn, label) {
    if (busy) return;
    wait(label);
    onBusy?.(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(fail(e));
    } finally {
      wait("");
      if (mounted.current) onBusy?.(false);
    }
  }
  const directId =
    !peer &&
    /^(?:https?:\/\/(?:www\.)?orcid\.org\/)?\d{4}-\d{4}-\d{4}-\d{3}[\dX]\/?$/i.test(
      q.trim(),
    );
  function find() {
    if (directId) return connect("orcidProfile", q.trim());
    action(async () => {
      show([]);
      const result = (await api.profile({ mode: "find", value: q })).filter(
        (x) => !peer || x.source !== "ORCID",
      );
      if (!result.length)
        warn("Нет совпадений. Попробуйте имя латиницей или ORCID.");
      show(result);
    }, "Ищу автора…");
  }
  function connect(mode, value) {
    action(async () => {
      const { stats, papers, partial, records, linked } = await api.profile({
        mode,
        value,
      });
      if (!mounted.current) return;
      const combined = mergeWorks(
          records || papers.map((title) => ({ title, source: stats.source })),
        ),
        merged = combined.papers,
        n = merged.length - db.papers.length;
      const profile: Record<string, string> = {
        ...db.profile,
        ...(stats.source === "ORCID"
          ? { orcid: stats.id }
          : {
              [stats.source]:
                stats.source === "OpenAlex"
                  ? "https://openalex.org/" + stats.id
                  : "https://scholar.google.com/citations?user=" + stats.id,
            }),
      };
      for (const key of ["eLIBRARY", "Google Scholar", "OpenAlex"])
        if (!profile[key] && linked?.[key]) profile[key] = linked[key];
      if (!profile.orcid && stats.orcid) profile.orcid = stats.orcid;
      if (!profile.latin && /^[a-z]/i.test(stats.name))
        profile.latin = stats.name;
      if (!profile.name && !profile.latin && stats.name)
        profile.name = stats.name;
      patch({
        ...(stats.source === "ORCID"
          ? {}
          : { metrics: { ...db.metrics, [stats.source]: stats } }),
        profile,
        ...combined,
        suggestions: [],
      });
      show([]);
      if (!compact)
        toast(
          (partial ? "Загружена часть списка. " : "") +
            "Добавлено работ · " +
            n,
        );
      onDone(stats.source, partial);
    }, "Загружаю работы и показатели…");
  }
  return (
    <div className="stack">
      <div className="row">
        <Field
          disabled={!!busy}
          aria-label={peer ? "Имя для сравнения" : "Поиск автора"}
          placeholder="Имя, ORCID или OpenAlex ID"
          value={q}
          on={(v) => {
            set(v);
            show([]);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && q.trim()) find();
          }}
        />
        <button
          className={peer ? "" : "primary"}
          disabled={!!busy || !q.trim()}
          onClick={find}
        >
          <Search />
          {peer ? "Найти коллегу" : directId ? "Загрузить" : "Найти автора"}
        </button>
      </div>
      {busy && <small>{busy}</small>}
      {error && <p role="alert">{error}</p>}
      {!!found.length && (
        <div className="list max-h-64 overflow-auto">
          {found.map((v) => (
            <div key={v.id} className="row author">
              <div className="grow">
                <b>{v.name}</b> ·{" "}
                {v.source === "ORCID" ? "ORCID" : fmt(v.count) + " работ"}{" "}
                <small>
                  {[v.org, v.orcid, v.source === "ORCID" ? "" : v.id]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              <Link
                url={
                  (v.source === "ORCID"
                    ? "https://orcid.org/"
                    : "https://openalex.org/") + v.id
                }
              >
                Профиль
              </Link>
              <button
                disabled={!!busy || (peer && v.id === db.metrics?.OpenAlex?.id)}
                onClick={() => {
                  if (!peer)
                    return connect(
                      v.source === "ORCID" ? "orcidProfile" : "works",
                      v.id,
                    );
                  patch({
                    peers: [...(db.peers || [])]
                      .filter((x) => x.id !== v.id)
                      .concat(v),
                  });
                  show([]);
                  set("");
                }}
              >
                {peer ? "Сравнить" : "Это я"}
              </button>
            </div>
          ))}
        </div>
      )}
      {!peer && !compact && !hideRefresh && (
        <div className="row flex-wrap">
          {db.metrics?.OpenAlex && (
            <button
              disabled={!!busy}
              onClick={() => connect("works", db.metrics?.OpenAlex.id)}
            >
              <RefreshCw />
              Обновить OpenAlex
            </button>
          )}
          {db.profile["Google Scholar"] && (
            <button
              disabled={!!busy}
              onClick={() => connect("scholar", db.profile["Google Scholar"])}
            >
              <RefreshCw />
              Загрузить из Google Scholar
            </button>
          )}
        </div>
      )}
    </div>
  );
}
export function Metrics({ select, preferred }) {
  const { go } = useUI();
  const [source, pick] = useState(
    preferred || (db.metrics?.OpenAlex ? "OpenAlex" : "Google Scholar"),
  );
  const m =
    db.metrics?.[source] ||
    db.metrics?.OpenAlex ||
    db.metrics?.["Google Scholar"];
  const tags = allTags();
  return (
    <>
      <div className="row">
        <div className="grow">
          <h2>
            {db.profile.name ||
              db.profile.latin ||
              m?.name ||
              "Научный профиль"}
          </h2>
          <small>
            {[
              db.profile.status,
              db.orgs.find((x) => x.id === db.primary)?.name,
              db.profile.city,
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
        </div>
        <button onClick={() => select("О себе")}>Изменить</button>
      </div>
      {!m && <Lookup onDone={pick} />}
      {m && (
        <div className="row flex-wrap">
          {Object.keys(db.metrics || {}).map((k) => (
            <button
              key={k}
              className={"chip " + (k === m.source ? "selected" : "")}
              onClick={() => pick(k)}
            >
              {k}
            </button>
          ))}
          <small>
            {m.name} · {new Date(m.updated).toLocaleDateString("ru-RU")}
          </small>
          <button
            className="textlink ml-auto"
            onClick={() => select("Профили")}
          >
            Обновить профили
          </button>
        </div>
      )}
      <div className="metrics">
        {(m ? values(m) : [db.papers.length, null, null, null]).map((v, i) => (
          <div key={i}>
            <small>{cols[i]}</small>
            <strong>{fmt(v)}</strong>
          </div>
        ))}
      </div>
      {m && <Graph years={m.years} />}
      <div className="row">
        <h3>Направления</h3>
        <button className="textlink ml-auto" onClick={() => select("Темы")}>
          Настроить
        </button>
      </div>
      <div className="row flex-wrap">
        {tags.map((t) => (
          <span className="subject" key={t}>
            {t}
          </span>
        ))}
        {!tags.length && (
          <button onClick={() => select("Темы")}>Добавить тему</button>
        )}
      </div>
      <div className="row profileActions flex-wrap">
        <button onClick={() => go("events")}>
          Конференции <ArrowRight />
        </button>
        <button onClick={() => go("funds")}>
          Финансирование <ArrowRight />
        </button>
        <button onClick={() => go("mobility")}>
          Мобильность <ArrowRight />
        </button>
      </div>
      {m?.source === "OpenAlex" && (
        <section className="stack">
          <h3>Сравнение в OpenAlex</h3>
          <Lookup peer />
          <table className="peers">
            <thead>
              <tr>
                <th>Автор</th>
                {cols.map((c) => (
                  <th key={c}>{c}</th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {[m, ...(db.peers || []).filter((p) => p.id !== m.id)].map(
                (p, i) => (
                  <tr key={p.id}>
                    <td>
                      <Link url={"https://openalex.org/" + p.id}>{p.name}</Link>
                    </td>
                    {values(p).map((v, j) => (
                      <td key={j}>{fmt(v)}</td>
                    ))}
                    <td>
                      {i > 0 && (
                        <button
                          className="plain"
                          title="Убрать из сравнения"
                          onClick={() =>
                            patch({
                              peers: db.peers?.filter((t) => t.id !== p.id),
                            })
                          }
                        >
                          <X />
                        </button>
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
