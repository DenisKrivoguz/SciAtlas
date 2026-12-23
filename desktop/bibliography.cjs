const titleKey = (v) =>
  String(v || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[‐‑‒–—―]/g, "-")
    .replace(/[\u00ad\u200b«»"“”]/g, "")
    .replace(/\s*([:;,!?-])\s*/g, "$1")
    .trim()
    .replace(/\.+$/, "")
    .replace(/\s+/g, " ");
const doiKey = (v) =>
  String(v || "")
    .match(/10\.\d{4,9}\/[^\s"<>]+/i)?.[0]
    .toLowerCase()
    .replace(/[.,;]+$/, "") || "";
function combine(existing, records, metadata = {}) {
  const byTitle = new Map(),
    byDOI = new Map(),
    all = new Map();
  function add(raw, old) {
    const title = String(raw.title || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 600),
      key = titleKey(title);
    if (!key) return;
    const doi = doiKey(raw.doi);
    const same = byTitle.get(key);
    const known =
      !old &&
      ((doi && byDOI.get(doi)) ||
        (same && (!doi || !same.doi || doi === same.doi) && same));
    const record = known || {
      title: old
        ? raw.title
        : all.has(title) && doi
          ? title + " [DOI " + doi + "]"
          : title,
      doi,
      sources: [],
    };
    if (doi) {
      record.doi = doi;
      byDOI.set(doi, record);
    }
    record.sources = [
      ...new Set(
        [...record.sources, ...(raw.sources || []), raw.source].filter(Boolean),
      ),
    ];
    byTitle.set(key, record);
    all.set(record.title, record);
  }
  for (const title of existing) add({ ...metadata[title], title }, true);
  for (const row of records)
    add(typeof row === "string" ? { title: row } : row, false);
  return {
    papers: [...all.keys()],
    paperMeta: Object.fromEntries(
      [...all].map(([title, { doi, sources }]) => [title, { doi, sources }]),
    ),
  };
}
function decodeFile(bytes) {
  const text = new TextDecoder().decode(bytes);
  return text.includes("\uFFFD")
    ? new TextDecoder("windows-1251").decode(bytes)
    : text;
}
function rincId(raw) {
  const q = String(raw || "").trim();
  if (/^\d{1,12}$/.test(q)) return q;
  try {
    const u = new URL(/^https?:/i.test(q) ? q : "https://" + q);
    if (!/^(?:www\.)?elibrary\.ru$/i.test(u.hostname)) return "";
    return u.search.match(/[?&]authorid=(\d{1,12})(?:&|$)/i)?.[1] || "";
  } catch {
    return "";
  }
}
function rincRows(html, decode) {
  const out = [],
    seen = new Set();
  const safe = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  for (const m of safe.matchAll(
    /<a\b[^>]*\bhref\s*=\s*["']?(?:(?:https?:)?\/\/(?:www\.)?elibrary\.ru)?\/?item\.asp\?id=(\d+)\b[^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const title = decode(m[2]);
    if (
      !title ||
      title.length < 4 ||
      seen.has(m[1]) ||
      /^(цитируется|скачать|открыть|полный текст|подробнее|\d+)$/i.test(title)
    )
      continue;
    seen.add(m[1]);
    out.push({ title, source: "РИНЦ" });
  }
  return out;
}
module.exports = { combine, decodeFile, rincId, rincRows, doiKey };
