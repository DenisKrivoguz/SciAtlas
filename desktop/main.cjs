const {
  app,
  BrowserWindow,
  ipcMain,
  shell,
  dialog,
  Menu,
  nativeTheme,
  Notification,
} = require("electron");
const { DatabaseSync } = require("node:sqlite");
const { spawn } = require("node:child_process");
const path = require("node:path"),
  fs = require("node:fs");
const engine = require("./engine.cjs");
app.setName("SciAtlas");
if (!app.isPackaged && process.env.SCI_TEST_DIR)
  app.setPath("userData", process.env.SCI_TEST_DIR);
if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}
let win, db, active, login;
function show() {
  if (win && !win.isDestroyed()) {
    win.show();
    win.focus();
    return;
  }
  win = new BrowserWindow({
    width: 1210,
    height: 808,
    minWidth: 920,
    minHeight: 625,
    show: false,
    title: "SciAtlas",
    ...(process.platform === "darwin"
      ? {
          titleBarStyle: "hiddenInset",
          trafficLightPosition: { x: 18, y: 18 },
          vibrancy: "sidebar",
          visualEffectState: "active",
          backgroundColor: "#00000000",
        }
      : { autoHideMenuBar: true, backgroundColor: "#ffffff" }),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.on("close", (e) => {
    if (active && !quitting) {
      e.preventDefault();
      win.hide();
    }
  });
  win.once("ready-to-show", () => win.show());
  win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
}
let quitting = false;
app.on("second-instance", show);
app.on("activate", () => {
  if (app.isReady()) show();
});
app.on("before-quit", () => {
  quitting = true;
  active?.abort();
  require("./runtime.cjs").stop();
});
app.on("window-all-closed", () => app.quit());
app.whenReady().then(() => {
  db = new DatabaseSync(path.join(app.getPath("userData"), "SciAtlas.sqlite"));
  db.exec(
    "CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY, content TEXT NOT NULL)",
  );
  const handle = (name, fn) =>
    ipcMain.handle(name, async (e, ...args) => {
      if (e.senderFrame !== win.webContents.mainFrame)
        throw Error("Недоступно");
      return fn(...args);
    });
  require("./updater.cjs").attach(handle, () => win);
  handle("load", () =>
    JSON.parse(
      db.prepare("SELECT content FROM workspace WHERE id=1").get()?.content ||
        "null",
    ),
  );
  handle("save", (data) => {
    const content = JSON.stringify(data);
    if (content.length > 16000000)
      throw Error("Слишком много данных для тестовой версии");
    db.prepare("INSERT OR REPLACE INTO workspace VALUES(1,?)").run(content);
  });
  handle("theme", (v) => {
    if (["light", "dark", "system"].includes(v)) nativeTheme.themeSource = v;
  });
  handle("open", (s) => {
    const u = engine.url(s);
    if (u) return shell.openExternal(u);
  });
  handle("mail", ({ email, subject, body }) => {
    if (/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(email))
      return shell.openExternal(
        "mailto:" +
          email +
          "?subject=" +
          encodeURIComponent(subject) +
          "&body=" +
          encodeURIComponent(body),
      );
  });
  require("./runtime.cjs").configure(app.getPath("userData"));
  handle("profile", require("./profiles.cjs").profiles);
  let checking = false;
  handle("refreshTrip", (input) =>
    require("./travel.cjs").find(input, AbortSignal.timeout(26000)),
  );
  handle("refreshEvents", async (input) => {
    if (checking) return [];
    checking = true;
    try {
      const search = require("./search.cjs"),
        { adapt } = require("./adapter.cjs");
      const criteria =
        input.group === "funds"
          ? input
          : { ...input, group: "events", region: "", extra: "" };
      const rows = await search.supplements(
        criteria,
        new AbortController().signal,
      );
      const events = engine.clean({
        items: adapt({ items: rows }, criteria, { code: "RU" }),
      });
      if (criteria.group === "events")
        await require("./facts.cjs").enrich(
          events,
          new AbortController().signal,
        );
      return events;
    } finally {
      checking = false;
    }
  });
  handle("eventFacts", async ({ source, references }) => {
    const { docs, ...f } = await require("./facts.cjs").inspect(
      source,
      AbortSignal.timeout(18000),
      undefined,
      references,
    );
    return f;
  });
  handle("photo", require("./photo.cjs").photo);
  handle("status", engine.status);
  handle("login", () => {
    if (!engine.cli() || login) return;
    login = spawn(engine.cli(), ["login"], {
      cwd: app.getPath("temp"),
      stdio: "ignore",
    });
    login.on("error", () => {
      login = null;
    });
    login.on("close", () => {
      login = null;
      win?.webContents?.send("progress", "Проверьте подключение");
    });
  });
  handle("orcid", async (id) => {
    if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(id))
      throw Error("Проверьте формат ORCID");
    const r = await fetch("https://pub.orcid.org/v3.0/" + id + "/works", {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok)
      throw Error(
        "ORCID не предоставил данные (" + r.status + "). Можно загрузить CSV.",
      );
    return (await r.json()).group.flatMap(
      (g) => g["work-summary"]?.[0]?.title?.title?.value || [],
    );
  });
  handle("export", async ({ text, ext }) => {
    if (!["ics", "txt", "csv", "json"].includes(ext)) return false;
    const file = await dialog.showSaveDialog(win, {
      defaultPath: "SciAtlas." + ext,
      filters: [{ name: ext, extensions: [ext] }],
    });
    if (file.canceled) return false;
    await fs.promises.writeFile(file.filePath, String(text), { mode: 0o600 });
    return true;
  });
  handle("cancel", () => active?.abort());
  handle("run", async (task) => {
    if (active) throw Error("Уже выполняется запрос");
    const ctl = (active = new AbortController());
    const report = (m) => win.webContents.send("progress", m);
    const timeout =
      task.mode === "search"
        ? null
        : setTimeout(
            () => ctl.abort("timeout"),
            task.mode === "pull" ? 3600000 : 1200000,
          );
    try {
      if (task.mode === "pull") {
        await require("./runtime.cjs").install(
          task.input.target,
          ctl.signal,
          report,
        );
        return { ok: true };
      }
      const result = await engine.run(task, ctl.signal, report);
      if (!win.isVisible())
        new Notification({
          title: "SciAtlas",
          body: "Задача завершена",
        }).show();
      return result;
    } catch (e) {
      if (ctl.signal.aborted)
        throw Error(
          ctl.signal.reason === "timeout"
            ? "Превышено время ожидания"
            : "Задача остановлена",
        );
      if (e.message === "fetch failed")
        throw Error(
          "Не удалось подключиться. Проверьте сеть и повторите попытку.",
        );
      throw e;
    } finally {
      if (timeout !== null) clearTimeout(timeout);
      active = null;
    }
  });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: "SciAtlas",
        submenu: [
          { role: "about", label: "О программе SciAtlas" },
          { type: "separator" },
          { role: "hide", label: "Скрыть SciAtlas" },
          { role: "quit", label: "Завершить SciAtlas" },
        ],
      },
      { role: "editMenu", label: "Правка" },
      { role: "windowMenu", label: "Окно" },
    ]),
  );
  show();
});
