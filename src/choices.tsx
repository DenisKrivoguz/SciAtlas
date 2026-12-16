import universities from "./universities.json";
import { createPortal } from "react-dom";
import React, { useEffect, useState } from "react";
import { api } from "./model";
import { Field } from "./ui";
const catalog = new Intl.DisplayNames("ru", { type: "region" });
const codes =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );
export const nation = (c: string) => catalog.of(c)!;
export const flag = (c: string) =>
  Array.from(c, (s) => String.fromCodePoint(s.charCodeAt(0) + 127397)).join("");
export const countries = codes.sort((a, b) =>
  nation(a).localeCompare(nation(b), "ru"),
);
export const places =
  "Москва|Санкт-Петербург|Ростов-на-Дону|Таганрог|Краснодар|Сочи|Симферополь|Севастополь|Донецк|Херсон|Волгоград|Ставрополь|Казань|Томск|Екатеринбург|Новосибирск|Красноярск|Владивосток|Самара|Омск|Воронеж|Нижний Новгород|Пермь|Уфа|Челябинск|Калининград|Иркутск|Астана|Алматы|Ереван|Минск|Ташкент|Пекин|Ханой".split(
    "|",
  );
export const areas =
  "Москва|Санкт-Петербург|Ростовская область|Краснодарский край|Республика Крым|Севастополь|Херсонская область|Донецкая Народная Республика|Ставропольский край|Республика Адыгея|Республика Дагестан|Республика Татарстан|Республика Башкортостан|Республика Бурятия|Красноярский край|Приморский край|Алтайский край|Пермский край|Хабаровский край|Московская область|Ленинградская область|Волгоградская область|Астраханская область|Воронежская область|Нижегородская область|Свердловская область|Томская область|Новосибирская область|Самарская область|Калининградская область|Иркутская область|Омская область|Челябинская область|Республика Алтай|Республика Ингушетия|Кабардино-Балкарская Республика|Республика Калмыкия|Карачаево-Черкесская Республика|Республика Карелия|Республика Коми|Республика Марий Эл|Республика Мордовия|Республика Саха (Якутия)|Республика Северная Осетия — Алания|Республика Тыва|Удмуртская Республика|Республика Хакасия|Чеченская Республика|Чувашская Республика|Забайкальский край|Камчатский край|Амурская область|Архангельская область|Белгородская область|Брянская область|Владимирская область|Вологодская область|Ивановская область|Калужская область|Кемеровская область|Кировская область|Костромская область|Курганская область|Курская область|Липецкая область|Магаданская область|Мурманская область|Новгородская область|Оренбургская область|Орловская область|Пензенская область|Псковская область|Рязанская область|Саратовская область|Сахалинская область|Смоленская область|Тамбовская область|Тверская область|Тульская область|Тюменская область|Ульяновская область|Ярославская область|Еврейская автономная область|Ненецкий автономный округ|Ханты-Мансийский автономный округ — Югра|Чукотский автономный округ|Ямало-Ненецкий автономный округ".split(
    "|",
  );
export const positions =
  "Студент|Бакалавр|Магистрант|Аспирант|Стажёр|Лаборант|Инженер|Ассистент|Преподаватель|Старший преподаватель|Доцент|Профессор|Младший научный сотрудник|Научный сотрудник|Старший научный сотрудник|Ведущий научный сотрудник|Главный научный сотрудник|Заведующий лабораторией|Заведующий кафедрой|Директор".split(
    "|",
  );

const directory = [
  ...universities,
  ...[
    "Московский государственный университет имени М. В. Ломоносова (МГУ)",
    "Высшая школа экономики (НИУ ВШЭ)",
    "Херсонский технический университет",
    "Донецкий ботанический сад",
    "Российская академия наук (РАН)",
  ].map((name) => [name, "", "", ""]),
];
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\d]+/gu, " ")
    .trim();
export function Choice({ items = [], org = false, ...props }: any) {
  const list = React.useId(),
    [extra, load] = useState<string[]>([]),
    [active, set] = useState(-1),
    [field, focus] = useState<HTMLInputElement | null>(null);
  const [pos, place] = useState<React.CSSProperties>({});
  const q = (props.value || "").trim();
  const matches = React.useMemo(() => {
    if (!org || !field) return [];
    const words = norm(q).split(" ");
    const all = [...directory, ...extra.map((name) => [name, "", "", ""])];
    const seen = new Set();
    return all
      .filter(([name, city, code, alias]) => {
        const text = norm(
          [name, city, code ? nation(code) : "", alias].join(" "),
        );
        if (seen.has(norm(name)) || !words.every((w) => text.includes(w)))
          return false;
        seen.add(norm(name));
        return true;
      })
      .sort(
        (a, b) =>
          Number(norm(b[0]).startsWith(norm(q))) -
          Number(norm(a[0]).startsWith(norm(q))),
      );
  }, [org, field, q, extra]);
  useEffect(() => {
    if (!org || !field) return;
    function position() {
      const r = field!.getBoundingClientRect();
      const up = window.innerHeight - r.bottom < 220 && r.top > 220;
      place({
        left: Math.min(r.left, innerWidth - 430),
        width: Math.max(410, r.width),
        ...(up ? { bottom: innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
        maxHeight: Math.min(274, up ? r.top - 12 : innerHeight - r.bottom - 12),
      });
    }
    position();
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    };
  }, [field, org]);
  useEffect(() => {
    set(-1);
    load([]);
    if (
      !org ||
      !field ||
      q.length < 3 ||
      directory.some(([name]) => name === q)
    )
      return;
    let current = true;
    const t = setTimeout(
      () =>
        api
          .profile({ mode: "org", value: q })
          .then((rows) => {
            if (current) load(rows);
          })
          .catch(() => {}),
      450,
    );
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [q, org, field]);
  useEffect(() => {
    if (active >= 0)
      document
        .getElementById(list + "-" + active)
        ?.scrollIntoView({ block: "nearest" });
  }, [active]);
  if (!org)
    return (
      <>
        <Field {...props} list={list} autoComplete="off" />
        <datalist id={list}>
          {items.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      </>
    );
  const choose = (i: number) => {
    props.on(matches[i][0]);
    field?.blur();
  };
  return (
    <>
      <Field
        {...props}
        autoComplete="off"
        role="combobox"
        aria-controls={list}
        aria-expanded={!!field}
        aria-activedescendant={active >= 0 ? list + "-" + active : undefined}
        onFocus={(e) => focus(e.currentTarget)}
        onBlur={() => focus(null)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            field?.blur();
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            set((i) =>
              Math.max(
                -1,
                Math.min(
                  matches.length - 1,
                  i + (e.key === "ArrowDown" ? 1 : -1),
                ),
              ),
            );
          }
          if (e.key === "Enter" && matches[active]) {
            e.preventDefault();
            choose(active);
          }
        }}
      />
      {field &&
        createPortal(
          <div
            role="listbox"
            id={list}
            className="orgOptions"
            style={pos}
            onMouseDown={(e) => e.preventDefault()}
          >
            {matches.map(([name, city, code], i) => (
              <button
                type="button"
                className="plain"
                tabIndex={-1}
                role="option"
                aria-selected={active === i}
                id={list + "-" + i}
                key={name}
                onClick={() => choose(i)}
              >
                <span>{name}</span>
                {city && (
                  <small>
                    {flag(code)} {city}
                  </small>
                )}
              </button>
            ))}
            {!matches.length && (
              <button
                type="button"
                className="plain"
                onClick={() => field.blur()}
              >
                Оставить введённое название
              </button>
            )}
          </div>,
          field.closest("dialog") || document.body,
        )}
    </>
  );
}
export function Countries({ values, on }) {
  const [q, set] = useState("");
  const fast = [
    "RU",
    "CN",
    "VN",
    "KZ",
    "UZ",
    "AM",
    "BY",
    "IN",
    "TH",
    "ID",
    "TM",
    "KG",
    "MN",
    "TJ",
    "AZ",
    "GE",
  ];
  const choose = (c) => {
    if (!values.includes(c)) on([...values, c]);
    set("");
    (document.activeElement as HTMLElement)?.blur();
  };
  return (
    <div className="row flex-wrap">
      <b>Страны</b>
      {values.map((c) => (
        <button
          key={c}
          className="chip selected"
          aria-label={"Убрать " + nation(c)}
          disabled={values.length === 1}
          onClick={() => on(values.filter((x) => x !== c))}
        >
          {flag(c)} {nation(c)} {values.length > 1 ? "×" : ""}
        </button>
      ))}
      <div className="nationPicker">
        <input
          aria-label="Добавить страну"
          placeholder="+ Страна"
          value={q}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.blur();
            if (e.key === "Enter") {
              const c = countries.find((c) =>
                nation(c).toLowerCase().startsWith(q.trim().toLowerCase()),
              );
              if (q && c) choose(c);
            }
          }}
        />
        <div className="countryOptions">
          {[...new Set([...fast, ...countries])]
            .filter(
              (c) =>
                !values.includes(c) &&
                nation(c).toLowerCase().includes(q.trim().toLowerCase()),
            )
            .map((c) => (
              <button key={c} className="plain" onClick={() => choose(c)}>
                {flag(c)} {nation(c)}
              </button>
            ))}
        </div>
      </div>
      {!values.includes("RU") && (
        <button className="textlink" onClick={() => choose("RU")}>
          + Россия
        </button>
      )}
    </div>
  );
}
