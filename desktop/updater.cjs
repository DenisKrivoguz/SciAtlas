const { app, shell, dialog } = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { pipeline } = require("node:stream/promises");
const { Transform } = require("node:stream");
const { check } = require("./releases.cjs");
function attach(handle, win) {
  const current = app.getVersion();
  const target = process.platform === "win32" ? "win-x64.zip" : "mac-arm64.zip";
  let checking,
    release,
    downloading = false;
  handle("version", () => current);
  handle("checkUpdate", async () => {
    checking ??= check(current, target).finally(() => {
      checking = null;
    });
    const next = await checking;
    release = next;
    return (
      next && {
        version: next.version,
        size: next.size,
        missing: !!next.missing,
      }
    );
  });
  handle("downloadUpdate", async (version) => {
    if (downloading) throw Error("Загрузка уже начата");
    downloading = true;
    let tmp;
    try {
      // A cached notification can survive a restart, the in-memory release cannot.
      const file =
        release?.version === version ? release : await check(current, target);
      if (!file?.sha || file.version !== version)
        throw Error("Повторите проверку");
      const result = await dialog.showSaveDialog(win(), {
        title: "Скачать SciAtlas " + version,
        defaultPath: path.join(app.getPath("downloads"), file.name),
        filters: [{ name: "ZIP", extensions: ["zip"] }],
      });
      if (result.canceled || !result.filePath) return false;
      const dest = result.filePath;
      tmp = dest + ".part-" + crypto.randomUUID();
      const res = await fetch(file.url, {
        signal: AbortSignal.timeout(600000),
      });
      const url = new URL(res.url);
      if (
        !res.ok ||
        url.protocol !== "https:" ||
        ![
          "github.com",
          "release-assets.githubusercontent.com",
          "objects.githubusercontent.com",
        ].includes(url.hostname)
      )
        throw Error("Файл недоступен");
      let received = 0;
      const hash = crypto.createHash("sha256");
      const verify = new Transform({
        transform(chunk, _, cb) {
          received += chunk.length;
          if (received > file.size) return cb(Error("Размер файла изменился"));
          hash.update(chunk);
          cb(null, chunk);
        },
      });
      await pipeline(
        res.body,
        verify,
        fs.createWriteStream(tmp, { flags: "wx", mode: 0o600 }),
      );
      if (received !== file.size || hash.digest("hex") !== file.sha)
        throw Error("Ошибка проверки SHA-256");
      await fs.promises.rename(tmp, dest);
      tmp = null;
      shell.showItemInFolder(dest);
      return true;
    } finally {
      if (tmp) await fs.promises.unlink(tmp).catch(() => {});
      downloading = false;
    }
  });
}
module.exports = { attach };
