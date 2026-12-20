import { eventNames } from "./eventText";
import { useUI } from "./ui";
import { change, db } from "./model";
import {
  CalendarDays,
  MapPin,
  Languages,
  Info,
  ChevronDown,
  Files,
} from "lucide-react";
import React from "react";
import { Entry, pretty, day } from "./model";
import { flag, nation } from "./choices";
import { Link } from "./ui";
const values = {
  rscf: "РНФ",
  ministry: "Минобрнауки",
  president: "Президентские гранты",
  innovation: "ФСИ",
  rgo: "РГО",
  others: "Другие",
};
export const agency = (x: Entry) => {
  const s = [x.host, x.source].join(" ");
  return /рго|rgo\.ru|географическое общество/i.test(s)
    ? "РГО"
    : /рнф|rscf\.ru|российский научный фонд/i.test(s)
      ? "РНФ"
      : /минобрнауки|министерство науки|minobrnauki/i.test(s)
        ? "Минобрнауки"
        : /содействия инновациям|fasie.ru|ФСИ/i.test(s)
          ? "ФСИ"
          : /президентских грантов/i.test(s)
            ? "Президентские гранты"
            : values[x.agency || ""] || "Другие";
};
export const concise = (s?: string) =>
  (s || "")
    .split(/[\n;]+/)
    .map((x) =>
      x
        .trim()
        .replace(
          /^(?:(?:на )?(?:официальн\S*\s+)?(?:сайт|страниц[ае]|организатор[ы]?|информационное письмо|каталог рнф|объявление)\s+(?:сообща[ею]т|указано|указывает|подтверждает|отмечает|пишет)[,:]?\s*(?:что\s*)?)/iu,
          "",
        ),
    )
    .filter(
      (x) =>
        x &&
        !/не (?:указан|уточн[её]н|извест|опубликован|привед[её]н|найден|подтвержд[её]н|объявлен)|нет (сведений|данных)|организатор.{0,30}сообща|традиционно|проверенн.{0,10}объявлен/i.test(
          x,
        ),
    )
    .join("\n");

export function shortTitle(v: string) {
  const rest = v
    .trim()
    .replace(
      /^(?:(?:[IVXLCDM]+|\d+(?:-я)?)\s+)?(?:(?:международная|всероссийская|российская|открытая|ежегодная|межрегиональная|региональная|молод[её]жная|студенческая|научная|научно[-– ](?:практическая|теоретическая|техническая|исследовательская))\s+)*конференция\s*(?:с международным участием\s*)?(?:[:–—-]\s*)?/i,
      "",
    )
    .trim();
  const short = rest
    .replace(
      /^(?:(?:20\d\d|\d+(?:st|nd|rd|th))\s+)*(?:International |Annual |Scientific )*(?:Conference|Symposium|Workshop) on\s+/i,
      "",
    )
    .replace(/^«(.+)»$/, "$1");
  return short.length > 4 && !/^по\s/i.test(short) ? short : v;
}
export function bases(v = "") {
  return [
    ...new Set(
      (
        v
          .split("\n")
          .filter(
            (line) =>
              !/прошлые выпуски|не индексир|не предусмотр|not indexed/i.test(
                line,
              ),
          )
          .join(" ")
          .match(
            /scopus|web of science|\bwos\b|(?<!\p{L})ринц(?!\p{L})|(?<!\p{L})вак(?!\p{L})|ei compendex/giu,
          ) || []
      ).map((b) =>
        /^(web|wos)/i.test(b)
          ? "WoS"
          : /^scopus/i.test(b)
            ? "Scopus"
            : /^ei compendex/i.test(b)
              ? "EI"
              : b.toUpperCase(),
      ),
    ),
  ].join(" · ");
}
const city = (x: Entry) =>
  concise(x.city || x.place)
    .split(/[,;·\n]/)
    .map((s) => s.trim().replace(/^г\.\s*/, ""))
    .find(
      (s) =>
        s &&
        (!x.countryCode || s !== nation(x.countryCode)) &&
        !/гостиниц|отель|hotel|университет|площадка|буквально|ул\.|организатор/i.test(
          s,
        ),
    ) || "";

export function organizer(x: Entry) {
  const short = concise(x.hostShort)
    .split(/[,;\n]/)[0]
    ?.trim();
  if (
    short &&
    !/\p{Script=Han}/u.test(short) &&
    short.length < 28 &&
    !/организатор|комитет/i.test(short)
  )
    return short;
  const s = concise(x.host || x.venue).split(/[,;\n]/)[0];
  const known = [
    [/桂林航天工业学院/, "GUAT"],
    [/中国地理信息产业协会/, "CAGIS"],
    [/Ботанический институт.*Комарова/i, "БИН РАН"],
    [
      /Пермский государственный национальный исследовательский университет/i,
      "ПГНИУ",
    ],
    [/Московский государственный университет (?:им|имени)/i, "МГУ"],
    [/Санкт-Петербургский государственный университет/i, "СПбГУ"],
    [/Южный федеральный университет/i, "ЮФУ"],
    [/Высшая школа экономики/i, "НИУ ВШЭ"],
    [/Казанский \(?приволжский\)? федеральный университет/i, "КФУ"],
    [/^Российская академия наук$/i, "РАН"],
  ] as const;
  return (
    known.find(([r]) => r.test(s))?.[1] ||
    s.match(/\(([А-ЯЁA-Z][А-ЯЁA-Zа-яё-]{1,14})\)/)?.[1] ||
    s
      .replace(/^ФГБ(?:ОУ ВО|НУ)\s+«?/, "")
      .replace(/»$/, "")
      .trim()
  );
}
const prices = (s: string) => [
  ...new Set(
    (
      s.match(
        /(?:[€$]\s*\d+(?:[ \u00a0.,]\d+)*|\d+(?:[ \u00a0.,]\d+)*\s*(?:₽|€|руб(?:лей|ля)?|евро|USD|EUR|RUB|KZT|BYN|CNY|INR|VND|THB|тенге|юаней|\$)|бесплатно)/gi,
      ) || []
    ).map((v) => v.replace(/руб(?:лей|ля)?/i, "₽").replace(/евро/i, "€")),
  ),
];
function rateLabel(s: string) {
  const src = s.split(/ · | — |: /)[0].replace(/^для /i, "");
  if (/дополнительн.{0,14}страниц/i.test(src)) return "Доп. страница";
  if (/таможенн/i.test(src)) return "РФ и ТС";
  if (/граждан россии/i.test(src)) return "РФ";
  if (/групп/i.test(src)) return "Группы";
  if (/студент|аспирант/i.test(src)) return "Студенты";
  if (/слушател|без публикаци/i.test(src)) return "Слушатели";
  if (/автор|стать[ия]|докладчик/i.test(src)) return "Авторы";
  if (/без членств/i.test(src)) return "Без членства";
  if (/член[ыа]/i.test(src)) return "Члены";
  return src !== s && src.length < 21 && !prices(src).length ? src : "Участие";
}
function rates(raw = "") {
  const rows = raw.split(/\n|;\s*/).flatMap((line) => {
    const nums = prices(line);
    if (!nums.length) return [];
    const label = rateLabel(line);
    return [{ label, nums, raw: line }];
  });
  const main = rows.filter((x) => !/Доп\.|Группы/.test(x.label));
  const group = new Map<string, string[]>();
  for (const { label, nums } of main.length ? main : rows)
    group.set(label, [...new Set([...(group.get(label) || []), ...nums])]);
  return [...group]
    .map(([label, nums]) => {
      const unit = (s: string) => s.replace(/[\d\s.,]/g, "").toLowerCase();
      const amounts = nums.filter((n) => unit(n) === unit(nums[0]));
      const sorted = amounts.sort(
        (a, b) =>
          parseFloat(a.replace(/[^\d.]/g, "")) -
          parseFloat(b.replace(/[^\d.]/g, "")),
      );
      return { label, price: (sorted.length > 1 ? "от " : "") + sorted[0] };
    })
    .sort(
      (a, b) =>
        Number(b.label === "Слушатели") - Number(a.label === "Слушатели"),
    );
}
export const briefCost = (s = "") =>
  [
    ...new Set(
      rates(s)
        .slice(0, 2)
        .map((r) => r.price),
    ),
  ].join(" / ");
export function country(x: Entry) {
  return /^[A-Z]{2}$/.test(x.countryCode || "")
    ? flag(x.countryCode!) + " " + nation(x.countryCode!)
    : "";
}
export const where = (x: Entry) =>
  [country(x), x.group === "events" ? city(x) : concise(x.city || x.place)]
    .filter(Boolean)
    .join(" · ");
export function participation(s = "") {
  if (/гибрид|смешан|hybrid/i.test(s)) return "Очно и онлайн";
  const modes = [
    /(?:^|[^а-я])очн|in.person/i.test(s) ? "Очно" : "",
    /онлайн|дистанц|online|virtual/i.test(s) ? "Онлайн" : "",
    /заочн/i.test(s) ? "Заочно" : "",
  ].filter(Boolean);
  return modes.length ? modes.join(" / ") : s.length < 25 ? s : "";
}
function ieeeMention(x: Entry) {
  return (
    x.group === "events" &&
    ((x.ieeeRole &&
      !/не указ|не заяв|не подтверж|не участвует/i.test(x.ieeeRole)) ||
      [x.title, x.originalTitle, x.titleEn, x.host, x.hostShort].some((v) =>
        /\bIEEE\b/i.test(v || ""),
      ) ||
      /^https?:\/\/(?:[\w.-]+\.)?ieee\.org\//i.test(x.source))
  );
}
export function eventCodes(x: Entry) {
  if (x.group !== "events") return "";
  const xplore =
    x.xploreStatus ||
    x.references?.find((r) =>
      /^https?:\/\/ieeexplore\.ieee\.org\//i.test(r.url),
    )?.title ||
    (/IEEE Xplore/i.test(x.ieeeRole || "") ? x.ieeeRole : "");
  const codes = bases(x.indexing);
  return [
    xplore &&
    !/не (?:предусмотр|заяв|указ|подтверждено наличие)|не будет|нет сведений|not (?:included|confirmed|available)|no information/i.test(
      xplore,
    )
      ? "IEEE Xplore"
      : ieeeMention(x)
        ? "IEEE"
        : "",
    codes,
  ]
    .filter(Boolean)
    .join(" · ");
}
const cut = (s: string, max = 34) =>
  s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;

function Hint({
  text,
  label,
  children,
}: {
  text: string;
  label: string;
  children?: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const anchor = React.useRef<HTMLButtonElement>(null);
  const id = React.useId(),
    pinned = React.useRef(false),
    timer = React.useRef<number>(0);
  const close = () => {
    clearTimeout(timer.current);
    ref.current?.hidePopover();
    pinned.current = false;
  };
  const defer = () => {
    clearTimeout(timer.current);
    if (!pinned.current) timer.current = window.setTimeout(close, 180);
  };
  function show() {
    clearTimeout(timer.current);
    const tip = ref.current,
      button = anchor.current;
    if (!tip || !button) return;
    const rect = button.getBoundingClientRect();
    tip.showPopover();
    const left = Math.max(
      12,
      Math.min(rect.right - 24, innerWidth - tip.offsetWidth - 12),
    );
    const y = rect.bottom + 8;
    tip.style.left = left + "px";
    tip.style.top =
      Math.max(
        10,
        Math.min(
          innerHeight - tip.offsetHeight - 10,
          y + tip.offsetHeight > innerHeight
            ? rect.top - tip.offsetHeight - 8
            : y,
        ),
      ) + "px";
  }
  React.useEffect(() => {
    window.addEventListener("resize", close);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("resize", close);
    };
  }, []);
  return (
    <span className="factTip">
      <button
        type="button"
        ref={anchor}
        aria-label={label}
        aria-controls={id}
        className="plain factIcon"
        onMouseEnter={show}
        onMouseLeave={defer}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) show();
        }}
        onBlur={defer}
        onClick={() => {
          if (pinned.current) close();
          else {
            show();
            pinned.current = true;
          }
        }}
      >
        <Info />
      </button>
      <div
        id={id}
        popover="auto"
        ref={ref}
        className="factBubble"
        onToggle={(e) => {
          if (e.newState === "closed") pinned.current = false;
        }}
        onMouseEnter={() => clearTimeout(timer.current)}
        onMouseLeave={defer}
      >
        <strong>{label}</strong>
        {children || text}
      </div>
    </span>
  );
}
function TitleLanguages({ x }: { x: Entry }) {
  const { run, busy } = useUI();
  const { original, ru, en } = eventNames(x);
  const canTranslate = !ru || (!en && !/[а-яё]/i.test(original));
  const details = [original, ru, en]
    .filter((s, i, a) => s && a.indexOf(s) === i)
    .join("\n\n");
  if (!canTranslate && !en && shortTitle(original) === original) return null;
  return (
    <div className="eventLanguages">
      {en && ru && <span lang="en">{en}</span>}
      {canTranslate && (
        <button
          className="textlink"
          disabled={!!busy}
          onClick={() =>
            run("translate", { title: original }, (result) => {
              const current = db.entries.find((i) => i.id === x.id);
              if (current && eventNames(current).original === original)
                change(x.id, { ...result, originalTitle: original });
            })
          }
        >
          <Languages />
          Перевести название
        </button>
      )}
      {!en && !canTranslate && <span>Полное название</span>}
      <Hint text={details} label="Название на языке оригинала" />
    </div>
  );
}
function stage(s: string) {
  if (/регистрац/i.test(s) && !/ранн|поздн|автор/i.test(s))
    return "Регистрация";
  if (/тезис/i.test(s)) return "Тезисы";
  if (/аннотац/i.test(s)) return "Аннотация";
  if (/оплат|взнос/i.test(s)) return "Оплата";
  return s;
}
function EventFacts({ x }: { x: Entry }) {
  const host = organizer(x);
  const location = city(x);
  const orgInfo = [x.host, x.venue]
    .filter((s, i, a) => s && a.indexOf(s) === i)
    .join("\n");
  const info = [
    x.indexing,
    x.indexHistory && "Прошлые выпуски · " + x.indexHistory,
    x.xploreStatus && "IEEE Xplore · " + x.xploreStatus,
    x.ieeeRole
      ? "IEEE · " + x.ieeeRole
      : ieeeMention(x) &&
        "IEEE указано в названии, у организатора или на сайте IEEE",
    x.journals,
  ]
    .filter(Boolean)
    .join("\n\n");
  const codes = eventCodes(x);
  const costs = rates(x.fees);
  const format = participation(x.attendance);
  const period =
    x.start &&
    (x.end && x.end > x.start
      ? new Intl.DateTimeFormat("ru-RU", {
          year: "numeric",
          month: "short",
          day: "numeric",
        }).formatRange(
          new Date(x.start + "T12:00:00"),
          new Date(x.end + "T12:00:00"),
        )
      : pretty(x.start));
  const refs = x.references || [];
  const notes = [x.theme, x.eligibility, x.requirements, x.terms, x.email]
    .map(concise)
    .filter((s, i, a) => s && a.indexOf(s) === i && !/^традиционно/i.test(s))
    .join("\n\n");
  const schedule = [
    ...(x.dates || []),
    { label: "Аннотация", date: x.abstractDue },
    { label: "Полная статья", date: x.paperDue },
    ...(x.deadline &&
    !(x.dates || []).some(
      (d) =>
        d.date === x.deadline &&
        (!x.deadlineLabel ||
          x.deadlineLabel.toLowerCase().includes(d.label.toLowerCase())),
    ) &&
    ![x.abstractDue, x.paperDue].includes(x.deadline)
      ? [{ label: x.deadlineLabel || "Регистрация", date: x.deadline }]
      : []),
  ]
    .map((d) => ({ ...d, label: stage(d.label) }))
    .filter(
      (d, i, all) =>
        d.date &&
        all.findIndex((y) => y.label === d.label && y.date === d.date) === i,
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="eventInfo">
      <TitleLanguages x={x} />
      <div className="eventHead">
        {period && (
          <div>
            <CalendarDays />
            <strong>{period}</strong>
          </div>
        )}
        {(location || country(x) || host) && (
          <div>
            <MapPin />
            <strong>
              {x.countryCode && location && flag(x.countryCode)}{" "}
              {location || country(x)}
            </strong>
            {host && <span>{cut(host, 25)}</span>}
            {(orgInfo || x.countryCode) && (
              <Hint
                text={[country(x), x.place !== location && x.place, orgInfo]
                  .filter(Boolean)
                  .join("\n")}
                label="Площадка и организаторы"
              />
            )}
          </div>
        )}
      </div>
      {schedule.length > 0 && (
        <div className="timeline">
          {schedule.map(({ label, date }, i) => {
            const pay = /оплат|взнос/i.test(label);
            const result = /решение|итоги|уведомление/i.test(label);
            const ended = !result && date < day();
            return (
              <div
                key={i}
                className={
                  ended ? "closed" : pay ? "pay" : result ? "decision" : ""
                }
              >
                <span title={label}>{cut(label, 23)}</span>
                <strong>
                  {result ? "" : "до "}
                  {pretty(date)}
                </strong>
                {ended && <small>{pay ? "Срок прошёл" : "Приём закрыт"}</small>}
              </div>
            );
          })}
        </div>
      )}
      <div className="eventSpecs">
        {(format || x.languages) && (
          <div>
            <span>Участие</span>
            <div>
              {[format, cut(concise(x.languages), 40)]
                .filter(Boolean)
                .join(" · ")}
              {((format !== x.attendance && x.attendance) ||
                (x.languages || "").length > 40) && (
                <Hint
                  label="Формат и языки"
                  text={[x.attendance, x.languages].filter(Boolean).join("\n")}
                />
              )}
            </div>
          </div>
        )}
        {x.fees && (
          <div>
            <span>Оргвзнос</span>
            <div className="feeLine">
              {costs.length ? (
                costs.slice(0, 3).map((c) => (
                  <span key={c.label}>
                    {c.label} <strong>{c.price}</strong>
                  </span>
                ))
              ) : (
                <span>Уточняется</span>
              )}
              <Hint text={x.fees} label="Все тарифы и условия" />
            </div>
          </div>
        )}
        {info && (
          <div>
            <span>Публикации</span>
            <div>
              <strong>
                {codes || (x.ieeeRole ? "IEEE" : "Условия публикации")}
              </strong>
              <Hint text={info} label="Сборник и индексация" />
            </div>
          </div>
        )}
        {(notes || refs.length > 0) && (
          <div>
            <span>Подробнее</span>
            <div className="eventResources">
              {notes && (
                <>
                  Условия участия
                  <Hint text={notes} label="Тематика и условия" />
                </>
              )}
              {refs.length > 0 && (
                <details>
                  <summary>
                    <Files />
                    Источники · {refs.length}
                    <ChevronDown />
                  </summary>
                  <div>
                    {refs.map((r) => (
                      <Link key={r.url} url={r.url}>
                        {r.title}
                      </Link>
                    ))}
                  </div>
                </details>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
export function Facts({ x }: { x: Entry }) {
  if (x.group === "events") return <EventFacts x={x} />;
  const fund = x.group === "funds";
  const legacy = (label: string) =>
    x.terms?.match(
      new RegExp(
        "(?:^|[.;\\n]\\s*)" + label + "\\s*[:—–-]\\s*([^.;\\n]+)",
        "i",
      ),
    )?.[1];
  const dates = (x.dates || []).map((d) => [d.label, pretty(d.date)]);
  const detail = [
    [
      fund ? "Начало приёма" : "Проведение",
      [pretty(x.start), x.end !== x.start && pretty(x.end)]
        .filter(Boolean)
        .join(" – "),
    ],
    ...(!x.dates?.some((d) => d.date === x.deadline) &&
    ![x.abstractDue, x.paperDue].includes(x.deadline)
      ? [[x.deadlineLabel || "Приём заявок", pretty(x.deadline)]]
      : []),
    ["Аннотация", pretty(x.abstractDue)],
    ["Полная статья", pretty(x.paperDue)],
    ...dates,
    [
      "Итоги",
      x.resultDate && /^\d{4}-\d\d-\d\d$/.test(x.resultDate)
        ? pretty(x.resultDate)
        : "",
    ],
    [fund ? "Страна" : "Место", where(x)],
    ["Площадка", x.venue],
    ["Участие", x.attendance],
    [fund ? "Фонд" : "Организатор", x.host],
    [fund ? "Финансирование" : "Оргвзнос", x.fees],
    ["Языки", x.languages || legacy("(?:рабочие )?языки?")],
    ["Тематика", x.theme || legacy("тематика")],
    ["Участники", x.eligibility],
    ["Приоритеты", x.priorities],
    ["IEEE", x.ieeeRole],
    ["IEEE Xplore", x.xploreStatus],
    ["Индексация", x.indexing],
    ["Журналы", x.journals],
    ["Контакт", x.email],
  ]
    .map(([label, v]) => [label, concise(v)])
    .filter(([, v]) => v);
  const extra = [
    [
      "Требования",
      fund || x.group === "mobility" ? x.requirements || x.terms : "",
    ],
    ["Документы", x.documents],
    ["Порядок подачи", x.steps],
  ].filter(([, v]) => concise(v));
  return (
    <>
      <div className="factGrid">
        {detail.map(([label, value], i) => (
          <div
            className={
              "fact tone" +
              (/заяв|статья|тезис|регистраци|аннотац/i.test(label!)
                ? 3
                : /оргвзнос|финансирование|участники|языки/i.test(label!)
                  ? 1
                  : /фонд|организатор|тематика|журналы|индексация/i.test(label!)
                    ? 2
                    : 0) +
              (value!.length > 80 ? " fullFact" : "")
            }
            key={i}
          >
            <small>{label}</small>
            {value}
            {x.deadline &&
              x.deadline < day() &&
              value === pretty(x.deadline) && (
                <span className="closed"> · Приём закрыт</span>
              )}
          </div>
        ))}
      </div>
      {extra.map(([label, v]) => (
        <details key={label} className="requirements">
          <summary>{label}</summary>
          <div className="whitespace-pre-line">{concise(v)}</div>
        </details>
      ))}
      {!!x.references?.length && (
        <div className="row flex-wrap">
          {x.references.map((r, i) => (
            <Link key={i} url={r.url}>
              {r.title}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
