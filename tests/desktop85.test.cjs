const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const runtime = require("../desktop/runtime.cjs");
const { profiles } = require("../desktop/profiles.cjs");

test("Local Qwen versions keep independent downloads and remember the choice", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sciatlas-settings-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  runtime.configure(dir);
  const win = process.platform === "win32";
  const root = path.join(dir, "engines");
  const bin = path.join(
    root,
    "llama-b13378." + (win ? "zip" : "tgz") + ".appfiles",
  );
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(
    path.join(bin, win ? "llama-server.exe" : "llama-server"),
    "",
  );
  const lite = path.join(root, "Qwen3-0.6B-Q8_0.gguf"),
    standard = path.join(root, "Qwen3-4B-Q4_K_M.gguf");
  // Only the status check needs these sizes. No weight files or network calls.
  const stat = fs.statSync;
  t.mock.method(fs, "statSync", (file, ...args) => {
    if (file === standard) return { size: 2497280256 };
    if (file === lite && fs.existsSync(lite)) return { size: 639446688 };
    return stat(file, ...args);
  });
  fs.writeFileSync(lite + ".part", "partial");
  assert.equal(runtime.qwenStatus().activeQwen, "standard");
  assert.equal(runtime.qwenStatus().litePartial, true);
  assert.equal(runtime.qwenStatus().standardPartial, false);
  const choose = (name) =>
    runtime.install("qwen", new AbortController().signal, assert.fail, name);
  await assert.rejects(choose("unknown"), /Неизвестная модель/);
  if (!runtime.qwenStatus().supported) return;
  fs.renameSync(lite + ".part", lite);
  await choose("lite");
  runtime.configure(dir);
  assert.equal(runtime.lightweight(), true);
  await choose("standard");
  assert.equal(runtime.lightweight(), false);
  await choose("lite");
  fs.unlinkSync(lite);
  assert.equal(runtime.qwenStatus().activeQwen, "standard");
});
test("ORCID onboarding uses public name and a single title per group", async (t) => {
  let offline = false;
  t.mock.method(global, "fetch", async (url) => {
    const name = {
      "given-names": { value: "Anna" },
      "family-name": { value: "Lee" },
    };
    const paper = { title: { title: { value: "Hydrology" } } };
    if (url.endsWith("/person")) return Response.json({ name });
    if (offline) throw Error("offline");
    return Response.json({ group: [{ "work-summary": [paper, paper] }, {}] });
  });
  const lookup = () =>
    profiles({
      mode: "orcidProfile",
      value: "https://orcid.org/0000-0002-1825-0097",
    });
  const full = await lookup();
  assert.equal(full.stats.name, "Anna Lee");
  assert.deepEqual(full.papers, ["Hydrology"]);
  assert.equal(full.partial, false);
  offline = true;
  assert.equal((await lookup()).partial, true);
});
