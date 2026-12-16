import React, { useEffect, useRef, useState } from "react";
import { api, db, patch, fail } from "./model";
import { Download, RefreshCw } from "lucide-react";
export function useUpdates(setting: string) {
  const [version, setVersion] = useState(""),
    [next, setNext] = useState<any>(null),
    [busy, setBusy] = useState(""),
    [message, setMessage] = useState("");
  const lock = useRef(false);
  useEffect(() => {
    api.version().then(setVersion);
  }, []);
  async function check(manual = true) {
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
      localStorage.setItem(
        "lastReleaseCheck",
        JSON.stringify({ time: Date.now(), version, result }),
      );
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
  useEffect(() => {
    if (!version || setting === "off") return;
    function poll() {
      let saved;
      try {
        saved = JSON.parse(localStorage.getItem("lastReleaseCheck") || "null");
      } catch {}
      const elapsed = Date.now() - saved?.time;
      if (saved?.version === version && elapsed >= 0 && elapsed < 86400000) {
        if (saved.result?.version) setNext(saved.result);
        return;
      }
      void check(false);
    }
    const first = setTimeout(poll, 4500),
      timer = setInterval(poll, 3600000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [version, setting]);
  return { version, next, busy, message, check, download };
}
export function Updates({ state: s }) {
  return (
    <section className="stack releaseBlock">
      <div className="row flex-wrap">
        <h3>SciAtlas {s.version}</h3>
        {s.next && !s.next.missing && (
          <button className="primary" disabled={!!s.busy} onClick={s.download}>
            <Download />
            Скачать {s.next.version} · {Math.ceil(s.next.size / 1000000)} МБ
          </button>
        )}
        <button
          className="ml-auto"
          onClick={() => s.check()}
          disabled={!!s.busy}
        >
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
                updates: e.target.checked ? "daily" : "off",
              },
            })
          }
        />
        Проверять GitHub раз в сутки
      </label>
      {s.message && <small role="status">{s.message}</small>}
    </section>
  );
}
