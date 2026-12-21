// Package the same platform-independent JS as the Mac build on a Mac.
import fs from "node:fs";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync as run } from "node:child_process";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { Resource, Data } = require("resedit");
const { NtExecutable, NtExecutableResource } = require("pe-library");
const { version, devDependencies } = require("../package.json");
const zip = resolve(process.argv[2] || "electron-v44.9.0-win32-x64.zip");
if (
  devDependencies.electron !== "44.9.0" ||
  createHash("sha256").update(fs.readFileSync(zip)).digest("hex") !==
    "88e08039d0ef359bab9f674e8051fa103bd8628ea7c5a5e1daaa610a8a0c6931"
)
  throw Error("Unexpected Windows Electron archive");
const asar = resolve(
  "release/mac-arm64/SciQuest.app/Contents/Resources/app.asar",
);
if (!fs.existsSync(asar)) throw Error("Run npm run package:mac first");
const temp = fs.mkdtempSync(resolve("release/windows-"));
const app = join(temp, "SciQuest");
run("unzip", ["-q", zip, "-d", app]);
fs.renameSync(
  join(app, "resources/default_app.asar"),
  join(temp, "default.asar"),
);
fs.copyFileSync(asar, join(app, "resources/app.asar"));
const original = join(temp, "electron.exe");
fs.renameSync(join(app, "electron.exe"), original);
const exe = NtExecutable.from(fs.readFileSync(original), { ignoreCert: true });
const res = NtExecutableResource.from(exe);
const group = Resource.IconGroupEntry.fromEntries(res.entries)[0];
const images = [16, 24, 32, 48, 64, 128, 256].map((n) => {
  const file = join(temp, n + ".png");
  run("sips", [
    "-z",
    String(n),
    String(n),
    "assets/SciAtlas.png",
    "--out",
    file,
  ]);
  return new Data.RawIconItem(fs.readFileSync(file), n, n, 32);
});
Resource.IconGroupEntry.replaceIconsForResource(
  res.entries,
  group.id,
  group.lang,
  images,
);
const vi = Resource.VersionInfo.fromEntries(res.entries)[0];
const nums = version.split(".").map(Number);
vi.setFileVersion(...nums, 0, 1033);
vi.setProductVersion(...nums, 0, 1033);
vi.setStringValues(
  { lang: 1033, codepage: 1200 },
  {
    FileDescription: "SciQuest",
    ProductName: "SciQuest",
    OriginalFilename: "SciQuest.exe",
    InternalName: "SciQuest",
    CompanyName: "SciQuest",
  },
);
vi.outputToResourceEntries(res.entries);
res.outputResource(exe);
fs.writeFileSync(join(app, "SciQuest.exe"), Buffer.from(exe.generate()));
run("zip", ["-qr", "windows.zip", "SciQuest"], { cwd: temp });
fs.renameSync(
  join(temp, "windows.zip"),
  resolve("release/SciAtlas-" + version + "-win-x64.zip"),
);
// Only remove this run's private staging directory after the ZIP is complete.
fs.rmSync(temp, { recursive: true, force: true });
