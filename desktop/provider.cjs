const runtime = require("./runtime.cjs");
const { spawn, execFile } = require("node:child_process");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { promisify } = require("node:util");
const cli = () =>
  [
    runtime.cli(),
    "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex",
    "/Applications/Codex.app/Contents/Resources/codex",
    "/opt/homebrew/bin/codex",
    "/usr/local/bin/codex",
    path.join(os.homedir(), ".local/bin/codex"),
  ].find((x) => fs.existsSync(x));

async function status() {
  const c = cli();
  const login = c
    ? await promisify(execFile)(c, ["login", "status"], { timeout: 8000 })
        .then((x) => /using ChatGPT/i.test(x.stderr + x.stdout))
        .catch(() => false)
    : false;
  return {
    codex: !!c,
    login,
    qwen: runtime.ready(),
    partial: runtime.partial(),
  };
}
function codex(prompt, signal, progress, web) {
  if (!cli()) throw Error("Нужен Codex CLI. Откройте настройки.");
  return new Promise((resolve, reject) => {
    const wd = fs.mkdtempSync(path.join(os.tmpdir(), "sciatlas-"));
    const child = spawn(
      cli(),
      [
        "exec",
        "--ephemeral",
        "--ignore-user-config",
        "--skip-git-repo-check",
        "--sandbox",
        "read-only",
        "--disable",
        "shell_tool",
        "--disable",
        "unified_exec",
        "-c",
        'web_search="' + (web ? "live" : "disabled") + '"',
        "--json",
        "--cd",
        wd,
        "-",
      ],
      { cwd: wd, signal },
    );
    let buffer = "",
      answer = "",
      error = "",
      debug = "",
      n = 0;
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (s) => {
      buffer += s;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        try {
          let x = JSON.parse(line);
          if (x.type === "error") error = x.message;
          if (x.type === "turn.failed") error = x.error?.message;
          if (x.type === "item.completed" && x.item?.type === "agent_message")
            answer = x.item.text;
          if (x.type === "item.completed" && x.item?.type === "web_search")
            progress("Проверяю источники · " + ++n);
        } catch {}
      }
    });
    child.stderr.on("data", (d) => (debug = (debug + d).slice(-1800)));
    child.on("error", reject);
    child.stdin.on("error", () => {});
    child.on("close", (code) => {
      try {
        fs.rmdirSync(wd);
      } catch {}
      if (!code && answer) return resolve(answer);
      reject(
        Error(
          /quota|usage limit/i.test(error + debug)
            ? "Лимит Codex исчерпан. Повторите позже."
            : "Codex не вернул ответ. Проверьте вход и сеть. " +
                (error || debug.split("\n").filter(Boolean).pop() || "").slice(
                  0,
                  200,
                ),
        ),
      );
    });
    child.stdin.end(prompt);
  });
}
module.exports = { cli, status, codex };
