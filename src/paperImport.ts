import Papa from "papaparse";
import { rincRows, decodeFile } from "../desktop/bibliography.cjs";
import { decodeHtml } from "../desktop/profiles.cjs";
export const pastedRinc = (html: string) => rincRows(html, decodeHtml);
export async function paperFile(f: File) {
  if (!f || f.size > 8000000) throw Error("Выберите файл до 8 МБ");
  const raw = decodeFile(await f.arrayBuffer());
  if (/\.html?$/i.test(f.name)) return rincRows(raw, decodeHtml);
  if (/\.ris$/i.test(f.name))
    return raw.split(/^ER\s*-/gm).map((s) => ({
      title: s.match(/^(?:TI|T1)\s*-\s*(.+)/m)?.[1],
      doi: s.match(/^DO\s*-\s*(.+)/m)?.[1],
    }));
  if (/\.bib$/i.test(f.name))
    return raw.split(/^@\w+\s*[{(]/gm).map((s) => ({
      title: s
        .match(/(?:^|[\s,])title\s*=\s*[{"]([\s\S]+?)["}]\s*(?:,|\n|$)/i)?.[1]
        .replace(/[{}]/g, ""),
      doi: s.match(/\bdoi\s*=\s*[{"]([^}"]+)/i)?.[1],
    }));
  if (/\.csv$/i.test(f.name)) {
    const rows = Papa.parse<string[]>(raw, { skipEmptyLines: true }).data;
    const col = rows[0]?.findIndex((x) =>
      /^(title|название|заглавие|название статьи|название публикации|название работы)$/i.test(
        x.trim(),
      ),
    );
    if (col == null || col < 0)
      throw Error("Нужен столбец Title или «Название»");
    const doi = rows[0].findIndex((x) => /^doi$/i.test(x.trim()));
    return rows.slice(1).map((r) => ({ title: r[col], doi: r[doi] }));
  }
  if (!/\.txt$/i.test(f.name))
    throw Error("Поддерживаются HTML, CSV, RIS, BibTeX и TXT");
  return raw.split(/\r?\n/).map((title) => ({ title }));
}
