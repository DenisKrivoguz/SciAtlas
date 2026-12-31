import { rolldown } from "rolldown";
import {
  readFileSync,
  mkdirSync,
  copyFileSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
import { resolve } from "node:path";
const out = process.argv[2];
if (!out) throw Error("Missing APK assets folder");
mkdirSync(out, { recursive: true });
for (const f of ["sfedu.png", "telegram.svg", "mark.png"])
  copyFileSync("public/" + f, out + "/" + f);
for (const f of readdirSync("android/notices"))
  copyFileSync("android/notices/" + f, out + "/" + f + ".txt");
copyFileSync("desktop/readStay.cjs", out + "/readStay.txt");
const html = readFileSync("dist/index.html", "utf8");
const js = html.match(/src="\.\/(assets\/[^"]+\.js)"/)[1],
  css = html.match(/href="\.\/(assets\/[^"]+\.css)"/)[1];
copyFileSync("dist/" + js, out + "/app.js");
writeFileSync(
  out + "/app.css",
  readFileSync("dist/" + css, "utf8") +
    "\n" +
    readFileSync("android/app.css", "utf8"),
);
writeFileSync(
  out + "/index.html",
  html
    .replace("connect-src 'none'", "connect-src 'self'")
    .replace(js, "app.js")
    .replace(css, "app.css")
    .replace(
      '<script type="module"',
      '<script src="./bridge.js"></script><script type="module"',
    ),
);
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const build = await rolldown({
  input: "android/bridge.js",
  platform: "browser",
  transform: { define: { __VERSION__: JSON.stringify(version) } },
  plugins: [
    {
      name: "android-services",
      resolveId(id) {
        if (
          [
            "./provider.cjs",
            "./runtime.cjs",
            "./photo.cjs",
            "./stayBrowser.cjs",
          ].includes(id)
        )
          return resolve("android/native.js");
        if (["node:child_process", "node:fs", "./readLetter.cjs"].includes(id))
          return "\0optional-pdftotext";
      },
      load(id) {
        if (id === "\0optional-pdftotext")
          return "module.exports={existsSync:()=>false}";
      },
    },
  ],
});
await build.write({ file: out + "/bridge.js", format: "iife", minify: true });
await build.close();
