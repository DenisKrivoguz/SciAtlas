const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  net = require("node:net");
const { execFile, spawn } = require("node:child_process");
const { promisify } = require("node:util");
const { setTimeout: delay } = require("node:timers/promises");
const execute = promisify(execFile);
const runtime = {
  file: "llama-b13378.tgz",
  size: 17704725,
  sha: "3bdf05a27e40859d07d3fd1b98acaa6f64c8949df91f1aac26cd7ccbb74ca792",
  url: "https://github.com/ggml-org/llama.cpp/releases/download/b13378/llama-b13378-bin-macos-arm64.tar.gz",
  bin: "llama-server",
};
const models = {
  lite: {
    file: "Qwen3-0.6B-Q8_0.gguf",
    label: "Qwen3 0.6B",
    size: 639446688,
    sha: "9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031",
    url: "https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q8_0.gguf",
  },
  standard: {
    label: "Qwen3 4B",
    file: "Qwen3-4B-Q4_K_M.gguf",
    size: 2497280256,
    sha: "7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5",
    url: "https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf",
  },
};
const codex = {
  file: "codex-0.178.0.tgz",
  size: 117984531,
  sha: "a28d9ea62b56fd3a14769f045f433020f654ebc72255cb998d82b59ae0bcbbf7",
  url: "https://github.com/openai/codex/releases/download/rust-v0.178.0/codex-aarch64-apple-darwin.tar.gz",
  bin: "codex-aarch64-apple-darwin",
};
const windows = process.platform === "win32" && process.arch === "x64";
if (windows) {
  Object.assign(runtime, {
    file: "llama-b13378.zip",
    size: 27534606,
    sha: "c73a1e0e4fb097dd1e5379e7f6c6c3ed77fb7288eea7231652ad10f33119f5d0",
    url: "https://github.com/ggml-org/llama.cpp/releases/download/b13378/llama-b13378-bin-win-cpu-x64.zip",
    bin: "llama-server.exe",
  });
  Object.assign(codex, {
    file: "codex-0.178.0-win.tgz",
    size: 135813672,
    sha: "52cc3086f23ad3e4fa07caf1cd7a2611f1909989c98aa2a98196e8d7c88d7b66",
    url: "https://github.com/openai/codex/releases/download/rust-v0.178.0/codex-x86_64-pc-windows-msvc.exe.tar.gz",
    bin: "codex-x86_64-pc-windows-msvc.exe",
  });
}
let root, child;
const configure = (dir) => {
  root = path.join(dir, "engines");
};
const size = (p) => fs.statSync(p, { throwIfNoEntry: false })?.size || 0;
const binary = (a) => {
  if (!root) return "";
  const dir = path.join(root, a.file + ".appfiles");
  if (!fs.existsSync(dir)) return "";
  const item = fs
    .readdirSync(dir, { recursive: true })
    .find((n) => path.basename(n) === a.bin);
  return item ? path.join(dir, item) : "";
};
const present = (model) =>
  !!root && size(path.join(root, model.file)) === model.size;
const partial = (model = models.standard) =>
  !!root && size(path.join(root, model.file + ".part")) > 0;
function qwenStatus() {
  const engine = !!binary(runtime);
  const standard = engine && present(models.standard),
    lite = engine && present(models.lite);
  let preferred;
  if (standard && lite) {
    try {
      preferred = fs
        .readFileSync(path.join(root, "active-qwen"), "utf8")
        .trim();
    } catch {}
  }
  const activeQwen =
    lite && (!standard || preferred === "lite")
      ? "lite"
      : standard
        ? "standard"
        : "";
  return {
    standard,
    lite,
    activeQwen,
    qwen: !!activeQwen,
    standardPartial: partial(),
    litePartial: partial(models.lite),
    partial: partial() || partial(models.lite),
    supported:
      windows || (process.platform === "darwin" && process.arch === "arm64"),
    engineReady: engine,
  };
}
const ready = () => qwenStatus().qwen;
const lightweight = () => qwenStatus().activeQwen === "lite";
async function parallel(
  a,
  part,
  start,
  signal,
  progress,
  request,
  chunk = 8 * 1024 * 1024,
) {
  const out = await fs.promises.open(part, "a", 0o600);
  try {
    while (start < a.size) {
      signal.throwIfAborted();
      const controller = new AbortController();
      const check = AbortSignal.any([
        signal,
        controller.signal,
        AbortSignal.timeout(90000),
      ]);
      const ranges = [];
      for (
        let pos = start;
        pos < Math.min(start + chunk * 3, a.size);
        pos += chunk
      )
        ranges.push([pos, Math.min(pos + chunk, a.size) - 1]);
      try {
        const parts = await Promise.all(
          ranges.map(async ([lo, hi]) => {
            const range = lo + "-" + hi;
            const r = await request(a.url, {
              signal: check,
              headers: { Range: "bytes=" + range },
            });
            if (
              r.status !== 206 ||
              r.headers.get("content-range") !== "bytes " + range + "/" + a.size
            ) {
              await r.body?.cancel?.().catch(() => {});
              throw Error("range");
            }
            const buf = Buffer.alloc(hi - lo + 1);
            let n = 0;
            for await (const data of r.body) {
              check.throwIfAborted();
              buf.set(data, n);
              n += data.length;
            }
            if (n !== buf.length) throw Error("short");
            return buf;
          }),
        );
        for (const buf of parts) {
          signal.throwIfAborted();
          await out.writeFile(buf);
          start += buf.length;
          progress(Math.floor((start * 100) / a.size));
        }
      } finally {
        controller.abort();
      }
    }
  } finally {
    await out.close();
  }
}
async function download(a, dir, signal, progress, request = fetch) {
  const dest = path.join(dir, a.file),
    part = dest + ".part";
  let start = size(part);
  if (start > a.size) {
    fs.unlinkSync(part);
    start = 0;
  }
  if (start < a.size) {
    const space = fs.statfsSync(dir);
    if (space.bavail * space.bsize < a.size - start + 400000000)
      throw Error(
        "Недостаточно места. Освободите ещё " +
          Math.ceil(
            (a.size - start + 400000000 - space.bavail * space.bsize) / 1e9,
          ) +
          " ГБ.",
      );
    if (a.label) {
      try {
        await parallel(a, part, start, signal, progress, request);
      } catch {
        signal.throwIfAborted();
      }
      start = size(part);
    }
    if (start < a.size) {
      const r = await request(a.url, {
        signal,
        headers: start ? { Range: "bytes=" + start + "-" } : {},
      }).catch((e) => {
        signal.throwIfAborted();
        throw Error(
          "Не удалось подключиться к " +
            new URL(a.url).hostname +
            ". Проверьте сеть и повторите загрузку.",
        );
      });
      if (r.status === 200) start = 0;
      else if (
        r.status !== 206 ||
        !r.headers.get("content-range")?.startsWith("bytes " + start + "-")
      )
        throw Error(
          "Не удалось скачать файл с " +
            new URL(a.url).hostname +
            " (" +
            r.status +
            "). Повторите загрузку.",
        );
      const out = await fs.promises.open(part, start ? "a" : "w", 0o600);
      try {
        let last = -1;
        for await (const buf of r.body) {
          signal.throwIfAborted();
          if (start + buf.length > a.size)
            throw Error("Размер файла отличается от ожидаемого");
          await out.writeFile(buf);
          start += buf.length;
          const pct = Math.floor((start * 100) / a.size);
          if (last !== pct) progress(pct);
          last = pct;
        }
      } finally {
        await out.close();
      }
    }
  }
  if (size(part) !== a.size)
    throw Error("Загрузка прервана. Нажмите «Продолжить».");
  const hash = crypto.createHash("sha256");
  for await (const b of fs.createReadStream(part, { signal })) hash.update(b);
  if (hash.digest("hex") !== a.sha) {
    fs.unlinkSync(part);
    throw Error("Контрольная сумма не совпала. Повторите загрузку.");
  }
  await fs.promises.rename(part, dest);
  return dest;
}
async function install(target, signal, progress, variant = "standard") {
  if (
    target !== "codex" &&
    (target !== "qwen" || !Object.hasOwn(models, variant))
  )
    throw Error("Неизвестная модель");
  const model = models[variant];
  if (!windows && (process.platform !== "darwin" || process.arch !== "arm64"))
    throw Error("Нужен Mac с Apple Silicon или Windows x64");
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const list = target === "codex" ? [codex] : [runtime, model];
  for (const a of list) {
    signal.throwIfAborted();
    if (a.bin ? binary(a) : present(a)) continue;
    const label =
      a === model ? model.label : a === runtime ? "Движок Qwen" : "Codex";
    progress("Подключение · " + label);
    const file = await download(a, root, signal, (n) =>
      progress(
        n === 100 ? "Проверяю файл · " + label : label + " · " + n + "%",
      ),
    );
    if (a.bin) {
      const dir = fs.mkdtempSync(path.join(root, "unpack-"));
      try {
        await execute(
          windows
            ? path.join(process.env.SystemRoot, "System32", "tar.exe")
            : "/usr/bin/tar",
          ["-xf", file, "-C", dir],
          { signal },
        );
        const bin = fs
          .readdirSync(dir, { recursive: true })
          .find((n) => path.basename(n) === a.bin);
        if (!bin) throw Error("Не найден исполняемый файл " + label);
        fs.chmodSync(path.join(dir, bin), 0o755);
        await execute(path.join(dir, bin), ["--version"], {
          cwd: dir,
          signal,
          timeout: 20000,
        });
        fs.renameSync(dir, file + ".appfiles");
        fs.unlinkSync(file);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  }
  if (target === "qwen") {
    signal.throwIfAborted();
    if (!present(model) || !binary(runtime))
      throw Error("Загрузка модели не завершена");
    const dest = path.join(root, "active-qwen");
    fs.writeFileSync(dest + ".tmp", variant, { mode: 0o600 });
    fs.renameSync(dest + ".tmp", dest);
  }
}
async function port() {
  const s = net.createServer();
  await new Promise((ok, no) => s.on("error", no).listen(0, "127.0.0.1", ok));
  const n = s.address().port;
  await new Promise((ok) => s.close(ok));
  return n;
}
function stop() {
  if (child) {
    child.kill();
    child = null;
  }
}
async function local(signal, progress) {
  const model = models[qwenStatus().activeQwen];
  if (!model) throw Error("Скачайте Qwen в настройках или выберите ChatGPT.");
  progress("Запускаю " + model.label);
  const p = await port(),
    key = crypto.randomBytes(32).toString("hex");
  const base = "http://127.0.0.1:" + p,
    headers = {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    };
  const bin = binary(runtime);
  signal.throwIfAborted();
  const server = (child = spawn(
    bin,
    [
      "-m",
      path.join(root, model.file),
      "--host",
      "127.0.0.1",
      "--port",
      String(p),
      "--api-key",
      key,
      "-c",
      "8192",
      "--parallel",
      "1",
      "--reasoning",
      "off",
      "--no-webui",
    ],
    { cwd: path.dirname(bin), stdio: "ignore" },
  ));
  let failed = false;
  server.on("error", () => (failed = true));
  for (let i = 0; i < 180; i++) {
    signal.throwIfAborted();
    if (failed || server.exitCode !== null)
      throw Error(
        "Qwen не запустилась. Проверьте свободную память и повторите.",
      );
    if (
      await fetch(base + "/health", {
        headers,
        signal: AbortSignal.timeout(1000),
      })
        .then((r) => r.ok)
        .catch(() => false)
    ) {
      return async (prompt, context) => {
        if (
          model === models.lite &&
          context?.mode === "search" &&
          context.input?.group === "events"
        )
          prompt = require("../android/compact.cjs").compact(prompt, context);
        const r = await fetch(base + "/v1/chat/completions", {
          headers,
          method: "POST",
          signal: AbortSignal.any([signal, AbortSignal.timeout(240000)]),
          body: JSON.stringify({
            model: "local",
            messages: [{ role: "user", content: prompt + "\n/no_think" }],
            temperature: 0.1,
            max_tokens: 2400,
            response_format: { type: "json_object" },
          }),
        });
        if (!r.ok)
          throw Error(
            "Qwen не обработала запрос. Сократите текст или число тем.",
          );
        return (await r.json()).choices[0].message.content;
      };
    }
    await delay(500, undefined, { signal });
  }
  throw Error("Запуск Qwen занял слишком много времени.");
}
module.exports = {
  configure,
  qwenStatus,
  lightweight,
  install,
  ready,
  partial,
  download,
  parallel,
  stop,
  local,
  cli: () => binary(codex),
};
