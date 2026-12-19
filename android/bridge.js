import { run, clean, status } from "../desktop/engine.cjs";
import { find } from "../desktop/travel.cjs";
import { supplements } from "../desktop/search.cjs";
import { adapt } from "../desktop/adapter.cjs";
import { enrich, inspect } from "../desktop/facts.cjs";
import { profiles } from "../desktop/profiles.cjs";
import { check } from "../desktop/releases.cjs";
import { invoke, photo } from "./native.js";
import { migrate } from "./migrate.cjs";

const rawFetch = window.fetch.bind(window);
window.fetch = (url, options = {}) => {
  const u = new URL(String(url));
  if (
    !["http:", "https:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    u.port
  )
    throw Error("Недоступный адрес");
  u.protocol = "https:";
  return rawFetch("/request?url=" + encodeURIComponent(u.href), {
    signal: options.signal,
  });
};
const version = __VERSION__;
let current = null,
  report = () => {};
window.sciProgress = (m) => report(m);
const external = (url) => {
  const u = new URL(url);
  if (["https:", "http:"].includes(u.protocol) && !u.username && !u.password)
    Sci.external(u.href);
};
window.atlas = {
  platform: "android",
  version: async () => version,
  theme: (value) => Sci.theme(value),
  progress: (fn) => {
    report = fn;
  },
  load: async () => {
    const raw = Sci.read();
    if (raw === "!") throw Error("Не удалось прочитать данные SciAtlas");
    if (raw) return JSON.parse(raw);
    const old = migrate(localStorage);
    if (old && !Sci.write(JSON.stringify(old)))
      throw Error("Не удалось перенести данные");
    return old;
  },
  save: async (db) => {
    if (!Sci.write(JSON.stringify(db)))
      throw Error("Проверьте свободное место");
  },
  open: external,
  mail: ({ email, subject, body }) => {
    if (/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(email))
      Sci.external(
        "mailto:" +
          email +
          "?subject=" +
          encodeURIComponent(subject) +
          "&body=" +
          encodeURIComponent(body),
      );
  },
  export: ({ ext, text }) => invoke("export", { ext, text }),
  checkUpdate: () => check(version, "android.apk"),
  downloadUpdate: async (wanted) => {
    const f = await check(version, "android.apk");
    if (!f?.url || f.version !== wanted) throw Error("Повторите проверку");
    external(f.url);
    return false;
  },
  profile: profiles,
  photo,
  status,
  login: () => invoke("login"),
  logout: () => invoke("logout"),
  cancelLogin: () => Sci.cancelLogin(),
  chooseModel: (id) => invoke("select", { id }),
  orcid: async (id) => {
    if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(id))
      throw Error("Проверьте формат ORCID");
    const r = await fetch("https://pub.orcid.org/v3.0/" + id + "/works", {
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) throw Error("ORCID не предоставил данные");
    return (await r.json()).group
      .flatMap((g) => g["work-summary"]?.[0]?.title?.title?.value || [])
      .slice(0, 2000);
  },
  refreshTrip: (input) => find(input, AbortSignal.timeout(26000)),
  refreshEvents: async (input) => {
    const criteria =
      input.group === "funds"
        ? input
        : { ...input, group: "events", region: "", extra: "" };
    const items = await supplements(criteria, AbortSignal.timeout(110000));
    const events = clean({ items: adapt({ items }, criteria, { code: "RU" }) });
    if (criteria.group === "events")
      await enrich(events, AbortSignal.timeout(45000));
    return events;
  },
  eventFacts: async ({ source, references }) => {
    let { docs, ...facts } = await inspect(
      source,
      AbortSignal.timeout(18000),
      undefined,
      references,
    );
    return facts;
  },
  cancel: () => current?.abort(),
  run: async (task) => {
    if (current) throw Error("Уже выполняется запрос");
    const ctl = (current = new AbortController());
    const limited = task.mode === "search" && task.settings.engine === "qwen";
    const timer = setTimeout(
      () => ctl.abort("timeout"),
      task.mode === "pull" ? 10800000 : limited ? 180000 : 7200000,
    );
    ctl.signal.addEventListener("abort", () => Sci.cancel());
    try {
      if (task.mode === "pull")
        return await invoke("install", { variant: task.input.variant });
      const result = await run(task, ctl.signal, (m) => {
        if (!ctl.signal.aborted && current === ctl) report(m);
      });
      ctl.signal.throwIfAborted();
      return result;
    } catch (error) {
      if (ctl.signal.aborted)
        throw Error(
          ctl.signal.reason === "timeout"
            ? limited
              ? "Поиск остановлен через 3 минуты. Найденные объявления сохранены."
              : "Время ожидания истекло"
            : "Задача остановлена",
        );
      throw error;
    } finally {
      clearTimeout(timer);
      current = null;
    }
  },
};
window.androidBack = () => {
  const pop = document.querySelector(":popover-open");
  if (pop) {
    pop.hidePopover();
    return true;
  }
  const modal = document.querySelector("dialog[open]");
  if (modal) {
    modal.dispatchEvent(new Event("cancel", { cancelable: true }));
    if (modal.open) modal.close();
    return true;
  }
  const frame = document.querySelector(".frame");
  if (frame && !frame.classList.contains("mini") && innerWidth < 990) {
    document.querySelector("header button").click();
    return true;
  }
  const home = document.querySelector("nav .nav");
  if (home && !home.classList.contains("active")) {
    home.click();
    return true;
  }
  return false;
};
