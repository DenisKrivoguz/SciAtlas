const fs = require("node:fs");
const path = require("node:path");
async function stayPage(url, signal) {
  if (!process.versions.electron || signal.aborted) return [];
  const { BrowserWindow, session } = require("electron");
  const u = new URL(url);
  if (
    !["ostrovok.ru", "www.ozon.ru", "travel.yandex.ru"].includes(u.hostname) ||
    u.protocol !== "https:"
  )
    return [];
  signal = AbortSignal.any([signal, AbortSignal.timeout(17500)]);
  const source = fs.readFileSync(path.join(__dirname, "readStay.cjs"), "utf8");
  const partition = "stay-" + u.hostname;
  const isolated = session.fromPartition(partition, { cache: false });
  isolated.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  isolated.setPermissionCheckHandler(() => false);
  if (!isolated.listenerCount("will-download"))
    isolated.on("will-download", (e) => e.preventDefault());
  const view = new BrowserWindow({
    width: 1150,
    height: 840,
    show: false,
    webPreferences: {
      partition,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: false,
    },
  });
  const wc = view.webContents;
  wc.setAudioMuted(true);
  wc.setWindowOpenHandler(() => ({ action: "deny" }));
  const restrict = (event, url) => {
    if (!url.startsWith(u.origin + "/")) event.preventDefault();
  };
  wc.on("will-navigate", restrict);
  wc.on("will-redirect", restrict);
  const close = () => {
    if (!view.isDestroyed()) view.destroy();
  };
  signal.addEventListener("abort", close, { once: true });
  try {
    let failed = false;
    wc.loadURL(url).catch(() => {
      failed = true;
    });
    const deadline = Date.now() + 15500;
    while (!failed && !view.isDestroyed() && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 700));
      if (view.isDestroyed()) break;
      const at = wc.getURL();
      if (!at) continue;
      if (!at.startsWith(u.origin + u.pathname) || /showcaptcha/.test(at))
        break;
      const raw = await Promise.race([
        wc.executeJavaScriptInIsolatedWorld(99, [{ code: source }]),
        new Promise((resolve) => setTimeout(() => resolve("[]"), 2500)),
      ]);
      if (typeof raw === "string" && raw.length < 100000 && raw !== "[]")
        return JSON.parse(raw);
    }
  } catch {
  } finally {
    signal.removeEventListener("abort", close);
    close();
  }
  return [];
}
module.exports = { stayPage };
