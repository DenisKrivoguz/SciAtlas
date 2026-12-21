import React, { useEffect, useRef, useState } from "react";
import { api, db, patch, fail } from "./model";
import { Download, RefreshCw } from "lucide-react";
import { About } from "./About";
export function useUpdates(setting: string) {
  const [version, setVersion] = useState(""),
    [next, setNext] = useState<any>(null),
    [busy, setBusy] = useState(""),
    [message, setMessage] = useState("");
  const lock = useRef(false);
  useEffect(() => {
    api.version().then(setVersion);
  }, []);
  async function check() {
    if (lock.current) return;
    lock.current = true;
    setBusy("Проверка…");
    setMessage("");
    try {
      const result = await api.checkUpdate();
      setNext(result);
      setMessage(
        result?.missing
          ? "Сборка для этой платформы ещё не готова"
          : result
            ? ""
            : "Установлена последняя версия",
      );
      lastSuccess.current = Date.now();
    } catch {
      setMessage("Не удалось проверить выпуск на GitHub");
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  async function download() {
    if (lock.current || !next) return;
    lock.current = true;
    setBusy("Загрузка…");
    setMessage("");
    try {
      if (await api.downloadUpdate(next.version))
        setMessage(
          "Архив проверен. Распакуйте его и замените приложение после выхода.",
        );
    } catch (e) {
      setMessage("Загрузка не завершена. " + fail(e));
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  const lastSuccess = useRef(0);
  useEffect(() => {
    if (!version || setting === "off") return;
    // Always check once on launch. A resumed app checks again when due.
    const launch = () => {
      if (!document.hidden) void check();
    };
    const poll = () => {
      if (Date.now() - lastSuccess.current >= 86400000) launch();
    };
    const first = setTimeout(launch, 1400),
      timer = setInterval(poll, 3600000);
    document.addEventListener("visibilitychange", poll);
    window.addEventListener("online", poll);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
      window.removeEventListener("online", poll);
    };
  }, [version, setting]);
  return { version, next, busy, message, check, download };
}
export function Updates({ state: s }) {
  return (
    <section className="releaseBlock" aria-label="О приложении">
      <div className="releaseIdentity">
        <img src="./mark.png" alt="" width={40} height={40} />
        <div>
          <h3>О приложении</h3>
          <small>SciQuest {s.version}</small>
        </div>
      </div>
      <About open={(url) => api.open(url)} />
      <div className="row flex-wrap releaseActions">
        {s.next && !s.next.missing && (
          <button className="primary" disabled={!!s.busy} onClick={s.download}>
            <Download />
            Скачать {s.next.version} · {Math.ceil(s.next.size / 1000000)} МБ
          </button>
        )}
        <button onClick={() => s.check()} disabled={!!s.busy}>
          <RefreshCw className={s.busy ? "animate-spin" : ""} />
          {s.busy || "Проверить обновления"}
        </button>
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={db.settings.updates !== "off"}
          onChange={(e) =>
            patch({
              settings: {
                ...db.settings,
                updates: e.target.checked ? "launch" : "off",
              },
            })
          }
        />
        Проверять обновления при запуске
      </label>
      {s.message && <small role="status">{s.message}</small>}
    </section>
  );
}
