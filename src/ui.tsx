import { displayTitle } from "./eventText";
import React, {
  useEffect,
  useRef,
  useState,
  createContext,
  useContext,
} from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { api, day, schedule } from "./model";
export const Context = createContext<any>(null);
export const useUI = () => useContext(Context);
export function Field({
  label,
  value,
  on,
  type = "text",
  options,
  placeholder = "",
  area = false,
  ...props
}: any) {
  let shared = {
    "aria-label": label,
    value: value || "",
    onChange: (e: any) => on(e.target.value),
    ...props,
  };
  return (
    <label className="field">
      {label && <span>{label}</span>}
      {options ? (
        <select {...shared}>
          {options.map((v: any) => (
            <option
              key={typeof v === "string" ? v : v[0]}
              value={typeof v === "string" ? v : v[0]}
            >
              {typeof v === "string" ? v : v[1]}
            </option>
          ))}
        </select>
      ) : area ? (
        <textarea placeholder={placeholder} {...shared} />
      ) : (
        <input type={type} placeholder={placeholder} {...shared} />
      )}
    </label>
  );
}
export function Link({ url, children }: any) {
  return url ? (
    <a
      href={url}
      draggable
      onClick={(e) => {
        e.preventDefault();
        api.open(url);
      }}
    >
      {children}
      <ArrowUpRight size={13} />
    </a>
  ) : null;
}
import { suggestTerms } from "./disciplines";
export function Tags({
  values,
  on,
  placeholder = "Добавить тему",
  compact = false,
}: any) {
  const [val, set] = useState("");
  const [focus, show] = useState(false),
    [cursor, move] = useState(-1),
    id = React.useId();
  const input = useRef<HTMLInputElement>(null);
  const choices = focus ? suggestTerms(val, values) : [];
  function add(chosen = val) {
    const v = chosen.trim().replace(/^#+/, "");
    if (v) {
      if (!values.some((x) => x.toLowerCase() === v.toLowerCase()))
        on([...values, v]);
      move(-1);
      input.current?.focus();
      set("");
    }
  }
  return (
    <div className={compact ? "tags compactTags" : "tags"}>
      <div className={compact ? "topicList" : "contents"}>
        {values.map((v: string) => (
          <button
            key={v}
            title={"Убрать «" + v + "»"}
            onClick={() => on(values.filter((x) => x !== v))}
          >
            <span>{v}</span>
            <X size={12} />
          </button>
        ))}
      </div>
      <input
        ref={input}
        aria-label={placeholder}
        value={val}
        placeholder={placeholder}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={!!choices.length}
        aria-controls={choices.length ? id : undefined}
        aria-activedescendant={choices[cursor] ? id + cursor : undefined}
        onFocus={() => show(true)}
        onBlur={() => show(false)}
        onChange={(e) => {
          set(e.target.value);
          move(-1);
          show(true);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape" && choices.length) {
            e.preventDefault();
            e.stopPropagation();
            show(false);
            return;
          }
          if (choices.length && ["ArrowUp", "ArrowDown"].includes(e.key)) {
            e.preventDefault();
            const n =
              e.key === "ArrowDown"
                ? (cursor + 1) % choices.length
                : cursor <= 0
                  ? choices.length - 1
                  : cursor - 1;
            move(n);
            document
              .getElementById(id + n)
              ?.scrollIntoView({ block: "nearest" });
            return;
          }
          if (e.key === "Enter") {
            e.preventDefault();
            add(choices[cursor] || val);
          }
        }}
      />
      <button className="plain" aria-label="Добавить" onClick={() => add()}>
        <Plus />
      </button>
      {!!choices.length && (
        <div className="termChoices" id={id} role="listbox">
          {choices.map((term, i) => (
            <button
              id={id + i}
              role="option"
              aria-selected={i === cursor}
              key={term}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(term)}
            >
              {term}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export function Modal({ children, title, close, action, wide = false }: any) {
  const { notices, msg } = useUI();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      className={wide ? "wide" : ""}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet">
        <div className="row">
          <h2 className="grow">{title}</h2>
          {action}
          <button
            className="plain ml-auto"
            onClick={close}
            aria-label="Закрыть"
          >
            <X />
          </button>
        </div>
        {notices}
        {msg && <p>{msg}</p>}
        {children}
      </div>
    </dialog>
  );
}
export function Empty({ icon: Icon, title, children }: any) {
  return (
    <div className="empty">
      <Icon size={34} strokeWidth={1.5} />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function Reply({ data }: any) {
  return data ? (
    <div className="reply">
      <div className="whitespace-pre-wrap">{data.answer}</div>
      {data.links?.map((x, i) => (
        <div key={i}>
          <Link url={x.url}>{x.title}</Link>
        </div>
      ))}
    </div>
  ) : null;
}
export function Calendar({ compact = false }) {
  const [when, set] = useState(new Date()),
    [sel, select] = useState("");
  const m = when.getMonth(),
    y = when.getFullYear(),
    offset = (new Date(y, m, 1).getDay() + 6) % 7;
  const list = schedule(),
    { open, go } = useUI();
  const visible = sel
    ? list.filter((x) => x.date === sel)
    : compact
      ? list.filter((x) => x.date >= day()).slice(0, 5)
      : list.filter((x) => x.date.startsWith(day(when).slice(0, 7)));
  const move = (d: number) => {
    set(new Date(y, m + d, 1));
    select("");
  };
  return (
    <div className={compact ? "calendar" : "calendar expanded"}>
      <div>
        <div className="row">
          <h3 className="capitalize">
            {when
              .toLocaleDateString("ru-RU", { month: "long", year: "numeric" })
              .replace(" г.", "")}
          </h3>
          <button
            className="plain ml-auto"
            title="Предыдущий месяц"
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            className="plain"
            title="Следующий месяц"
            onClick={() => move(1)}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="month">
          {"Пн Вт Ср Чт Пт Сб Вс".split(" ").map((v) => (
            <small key={v}>{v}</small>
          ))}
          {Array.from(
            { length: offset + new Date(y, m + 1, 0).getDate() },
            (_, i) => {
              const n = i - offset + 1,
                d = day(new Date(y, m, n));
              return n <= 0 ? (
                <span key={i} />
              ) : (
                <button
                  key={d}
                  aria-pressed={sel === d}
                  aria-label={new Date(y, m, n).toLocaleDateString("ru-RU", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                  className={[
                    "plain",
                    day() === d ? "today" : "",
                    sel === d ? "chosen" : "",
                    list.some((x) => x.date === d) ? "event" : "",
                  ].join(" ")}
                  onClick={() => select(d === sel ? "" : d)}
                >
                  {n}
                </button>
              );
            },
          )}
        </div>
      </div>
      <div className="agenda">
        <h3>
          {sel
            ? new Date(sel + "T12:00").toLocaleDateString("ru-RU", {
                day: "numeric",
                month: "long",
              })
            : compact
              ? "Ближайшие даты"
              : "События месяца"}
        </h3>
        {visible.map((x) => (
          <button
            key={x.item.id + x.label}
            className="line"
            onClick={() => open(x.item.id)}
          >
            <span>
              <small>
                {x.date.split("-").reverse().slice(0, 2).join(".")} · {x.label}
              </small>
              {displayTitle(x.item)}
            </span>
          </button>
        ))}
        {!visible.length && <p>На эти даты ничего не запланировано.</p>}
        {compact && (
          <button className="textlink" onClick={() => go("calendar")}>
            Весь календарь <ChevronRight />
          </button>
        )}
      </div>
    </div>
  );
}
