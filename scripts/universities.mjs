// Build a small CC0 ROR index from cached v2 responses (one file per country and page).
// https://api.ror.org/v2/organizations?filter=country.country_code:RU,types:education&page=1 → RU1
import fs from "node:fs";
const dir = process.argv[2] || "registry";
const records = new Map();
const cities = {
  "Rostov-on-Don": "Ростов-на-Дону",
  "Rostov-na-Donu": "Ростов-на-Дону",
  Novocherkassk: "Новочеркасск",
  Taganrog: "Таганрог",
  Moscow: "Москва",
  "Saint Petersburg": "Санкт-Петербург",
  Tashkent: "Ташкент",
  Minsk: "Минск",
  Yerevan: "Ереван",
  Almaty: "Алматы",
  Astana: "Астана",
  Bishkek: "Бишкек",
  Dushanbe: "Душанбе",
  Tbilisi: "Тбилиси",
  Baku: "Баку",
  Ashgabat: "Ашхабад",
};
for (const f of fs
  .readdirSync(dir)
  .filter((x) => /^[A-Z]{2}\d+$/.test(x))
  .sort()) {
  for (const entry of JSON.parse(fs.readFileSync(dir + "/" + f)).items) {
    const loc = entry.locations[0].geonames_details;
    const name = (
      entry.names.find((n) => n.lang === "ru" && n.types.includes("label")) ||
      entry.names.find((n) => n.types.includes("ror_display"))
    ).value.replace(/^учреждение высшего образования /i, "");
    const aliases = [
      ...entry.names.map((n) => n.value).filter((x) => x !== name),
      name
        .split(/[\s-]+/)
        .filter((x) => /^[а-яё]/i.test(x))
        .map((x) => x[0])
        .join("")
        .toUpperCase(),
    ];
    if (/Ростовский государственный экономический/i.test(name))
      aliases.push("РИНХ");
    if (/Ростовский государственный медицинский/i.test(name))
      aliases.push("РостГМУ");
    records.set(entry.id, [
      name,
      cities[loc.name] || loc.name,
      loc.country_code,
      aliases.join(" "),
    ]);
  }
}
fs.writeFileSync(
  "src/universities.json",
  JSON.stringify(
    Array.from(records.values()).sort((a, b) => a[0].localeCompare(b[0], "ru")),
  ) + "\n",
);
