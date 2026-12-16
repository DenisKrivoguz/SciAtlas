import { rolldown } from "rolldown";
import { readFileSync, mkdirSync, copyFileSync } from "node:fs";
const out = "release/android/assets";
mkdirSync(out, { recursive: true });
for (const f of ["index.html", "app.css"])
  copyFileSync("android/" + f, out + "/" + f);
copyFileSync("public/telegram.svg", out + "/telegram.svg");
copyFileSync("public/sfedu.png", out + "/sfedu.png");
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const build = await rolldown({
  input: "android/App.tsx",
  platform: "browser",
  transform: {
    define: {
      "process.env.NODE_ENV": '"production"',
      __VERSION__: JSON.stringify(version),
    },
  },
  plugins: [
    {
      name: "catalog-only",
      resolveId(id) {
        if (["node:child_process", "node:fs", "./photo.cjs"].includes(id))
          return "\0no-node";
      },
      load(id) {
        if (id === "\0no-node") return "module.exports={existsSync:()=>false}";
      },
    },
  ],
});
await build.write({ file: out + "/app.js", format: "iife", minify: true });
await build.close();
