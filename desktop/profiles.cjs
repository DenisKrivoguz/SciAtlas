const stripTags = (value) =>
  String(value ?? "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ");
const decodeHtml = (value) =>
  stripTags(value)
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/\s+/g, " ")
    .trim();

function googleScholarId(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  let id = raw;
  if (/^https?:\/\//i.test(raw)) {
    let url;
    try {
      url = new URL(raw);
    } catch {
      return "";
    }
    if (
      url.protocol !== "https:" ||
      !/(^|\.)scholar\.google\.(com|ru)$/i.test(url.hostname)
    )
      return "";
    id = url.searchParams.get("user") ?? "";
  }
  return /^[A-Za-z0-9_-]{4,64}$/.test(id) ? id : "";
}

function scholarTableRows(html) {
  const tables = [
    ...String(html).matchAll(/<table\b([^>]*)>([\s\S]*?)<\/table>/gi),
  ];
  const preferred = tables.find(([, attributes]) =>
    /\bid\s*=\s*["']gsc_rsb_st["']/i.test(attributes),
  );
  const candidates = preferred
    ? [preferred, ...tables.filter((table) => table !== preferred)]
    : tables;
  for (const [, , table] of candidates) {
    const headings = [
      ...table.matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi),
    ].map(([, value]) => decodeHtml(value));
    const recentHeading = headings.find((value) =>
      /^since\s+\d{4}$/i.test(value),
    );
    const recentPeriod = recentHeading
      ? `с ${recentHeading.match(/\d{4}/)?.[0]} года`
      : "за недавний период";
    const rows = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
      .map(([, row]) => {
        const cells = [
          ...row.matchAll(/<(th|td)\b([^>]*)>([\s\S]*?)<\/\1>/gi),
        ].map(([, tag, attributes, value]) => ({
          tag: tag.toLowerCase(),
          attributes,
          text: decodeHtml(value),
        }));
        const labelCell =
          cells.find((cell) => /\bgsc_rsb_sc1\b/i.test(cell.attributes)) ??
          cells.find((cell) => cell.tag === "th") ??
          cells[0];
        if (!labelCell) return null;
        const valueCells = cells.filter(
          (cell) =>
            cell !== labelCell &&
            (cell.tag === "td" || /\bgsc_rsb_std\b/i.test(cell.attributes)),
        );
        const values = valueCells
          .filter((cell) => /\d/.test(cell.text))
          .map((cell) => Number(cell.text.replace(/[^\d]/g, "")) || 0);
        const rawLabel = labelCell.text
          .toLowerCase()
          .replace(/\s+/g, " ")
          .trim();
        const label = /citation|цитирован|引用/i.test(rawLabel)
          ? "citations"
          : /h\s*[- ]?index|индекс\s*h/i.test(rawLabel)
            ? "h-index"
            : /i10\s*[- ]?index|индекс\s*i10/i.test(rawLabel)
              ? "i10-index"
              : rawLabel;
        return { label, values };
      })
      .filter((row) => row?.label && row.values.length);
    if (rows.length) return { rows, recentPeriod };
  }
  return { rows: [], recentPeriod: "недавний период" };
}

function scholarCitationsByYear(html) {
  const source = String(html ?? "");
  const values = (className) =>
    [
      ...source.matchAll(
        new RegExp(
          `<span\\b[^>]*class=["'][^"']*\\b${className}\\b[^"']*["'][^>]*>([\\s\\S]*?)<\\/span>`,
          "gi",
        ),
      ),
    ].map(([, value]) => decodeHtml(value));
  const years = values("gsc_g_t").map((value) =>
    Number(value.match(/\b(?:19|20)\d{2}\b/)?.[0]),
  );
  const counts = values("gsc_g_al").map((value) =>
    Number(value.replace(/[^\d]/g, "")),
  );
  return years
    .map((year, index) => ({ year, citations: counts[index] }))
    .filter(
      (item) => Number.isInteger(item.year) && Number.isFinite(item.citations),
    )
    .sort((a, b) => a.year - b.year)
    .filter(
      (item, index, list) =>
        index === list.findIndex((candidate) => candidate.year === item.year),
    );
}

function parseGoogleScholarMetrics(html) {
  const source = String(html ?? "");
  if (
    /unusual traffic|not a robot|captcha|automated queries|обнаружен необычный трафик/i.test(
      source,
    )
  ) {
    throw new Error(
      "Google Scholar временно ограничил автоматическое чтение профиля. Повторите позже.",
    );
  }
  const { rows, recentPeriod } = scholarTableRows(source);
  if (!rows.length)
    throw new Error(
      "Google Scholar не вернул таблицу метрик для автоматического чтения. Это не означает, что профиль закрыт: сервис мог отдать страницу согласия или защиты от запросов. Попробуйте снова позже.",
    );
  const find = (label) => rows.find((row) => row.label === label)?.values ?? [];
  const name = decodeHtml(
    source.match(
      /<div\b[^>]*id=["']gsc_prf_in["'][^>]*>([\s\S]*?)<\/div>/i,
    )?.[1] ?? "",
  );
  const publications = [
    ...source.matchAll(/<tr\b[^>]*class=["'][^"']*\bgsc_a_tr\b[^"']*["']/gi),
  ].length;
  const metrics = {
    citations: find("citations"),
    hIndex: find("h-index"),
    i10Index: find("i10-index"),
    visiblePublications: publications,
    citationsByYear: scholarCitationsByYear(source),
    recentPeriod,
    name,
    updatedAt: new Date().toISOString(),
  };
  if (
    !metrics.citations.length ||
    !metrics.hIndex.length ||
    !metrics.i10Index.length
  ) {
    throw new Error(
      "Google Scholar вернул страницу без полного набора метрик.",
    );
  }
  return metrics;
}

async function get(url, service, html = false) {
  let r;
  try {
    r = await fetch(url, {
      signal: AbortSignal.timeout(16000),
      headers: { Accept: html ? "text/html" : "application/json" },
    });
  } catch {
    throw Error(service + " недоступен. Проверьте сеть и повторите.");
  }
  if (!r.ok)
    throw Error(
      service + " не предоставил данные (" + r.status + "). Повторите позже.",
    );
  return html ? r.text() : r.json();
}
const alex = (endpoint, params) =>
  get(
    "https://api.openalex.org/" + endpoint + "?" + new URLSearchParams(params),
    "OpenAlex",
  );
function author(x) {
  return {
    id: x.id.split("/").pop(),
    name: x.display_name,
    org: x.last_known_institutions?.map((y) => y.display_name).join(", "),
    orcid: x.orcid?.split("/").pop(),
    source: "OpenAlex",
    citations: x.cited_by_count,
    h: x.summary_stats?.h_index,
    i10: x.summary_stats?.i10_index,
    count: x.works_count,
    years: (x.counts_by_year || [])
      .filter((y) => Number.isFinite(y.cited_by_count))
      .map((y) => ({ year: y.year, citations: y.cited_by_count }))
      .sort((a, b) => a.year - b.year),
    updated: new Date().toISOString(),
  };
}
async function profiles({ mode, value }) {
  const q = String(value || "")
    .trim()
    .slice(0, 200);
  if (!q) throw Error("Введите имя или идентификатор");
  if (mode === "org") {
    const data = await get(
      "https://api.ror.org/v2/organizations?query=" + encodeURIComponent(q),
      "ROR",
    );
    return data.items
      .slice(0, 20)
      .map((x) => {
        const title =
          x.names.find((n) => n.lang === "ru" && n.types.includes("label"))
            ?.value ||
          x.names.find((n) => n.types.includes("ror_display"))?.value;
        const alias = x.names.find((n) =>
          n.value.toLowerCase().includes(q.toLowerCase()),
        )?.value;
        return alias && title && !title.toLowerCase().includes(q.toLowerCase())
          ? title + " (" + alias + ")"
          : title;
      })
      .filter(Boolean);
  }
  const id = q.split(/[?#]/)[0].split("/").filter(Boolean).pop() || "";
  const orcid = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i.test(id)
    ? id.toUpperCase()
    : "";
  if (mode === "orcidProfile") {
    if (!orcid) throw Error("Проверьте номер ORCID");
    const base = "https://pub.orcid.org/v3.0/" + orcid + "/";
    const [person, works] = await Promise.allSettled([
      get(base + "person", "ORCID"),
      get(base + "works", "ORCID"),
    ]);
    if (person.status === "rejected" && works.status === "rejected")
      throw person.reason;
    const name = person.status === "fulfilled" ? person.value?.name : null;
    const fullName =
      name?.["credit-name"]?.value ||
      [name?.["given-names"]?.value, name?.["family-name"]?.value]
        .filter(Boolean)
        .join(" ");
    const papers =
      works.status === "fulfilled"
        ? (works.value.group || []).flatMap(
            (g) => g["work-summary"]?.[0]?.title?.title?.value || [],
          )
        : [];
    if (!fullName && !papers.length)
      throw Error(
        "Нет открытого имени и работ в ORCID. Попробуйте поиск по ФИО.",
      );
    return {
      stats: { source: "ORCID", id: orcid, orcid, name: fullName },
      papers,
      partial: works.status === "rejected",
    };
  }
  if (mode === "find") {
    if (/^A\d+$/i.test(id))
      return [author(await alex("authors/" + id.toUpperCase(), {}))];
    if (orcid) {
      const res = await alex("authors", {
        filter: "orcid:" + orcid,
        per_page: 10,
      });
      return res.results
        .map(author)
        .filter((a) => a.orcid?.toUpperCase() === orcid);
    }
    const query = q.replace(/[,|:]/g, " ").replace(/\s+/g, " ").trim();
    const search = async (term) =>
      (
        await alex("authors", {
          filter: "display_name.search:" + term,
          per_page: 10,
        })
      ).results.map(author);
    const names = query.split(" ");
    const results = await search(query);
    if (!/[а-яё]/i.test(query) || names.length < 2 || results.length >= 5)
      return results;
    const latin =
      "a b v g d e e zh z i i k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya".split(
        " ",
      );
    const alternative = [names[1], names[0]]
      .join(" ")
      .toLowerCase()
      .replace(
        /[а-яё]/gu,
        (c) => latin["абвгдеёжзийклмнопрстуфхцчшщъыьэюя".indexOf(c)],
      )
      .replace(/_/g, "");
    const more = await search(alternative).catch(() => []);
    return [
      ...new Map([...results, ...more].map((r) => [r.id, r])).values(),
    ].slice(0, 10);
  }
  if (mode === "works" && /^A\d+$/i.test(q)) {
    const stats = author(await alex("authors/" + q, {})),
      papers = [];
    let partial = false;
    // Cursor pagination is independent of page size and the offset ceiling.
    let cursor = "*";
    const visited = new Set(),
      ids = new Set();
    while (cursor && !visited.has(cursor)) {
      visited.add(cursor);
      let data;
      try {
        data = await alex("works", {
          filter: "author.id:" + q,
          select: "id,title",
          per_page: 100,
          cursor,
        });
        if (!Array.isArray(data.results))
          throw Error("Нет списка публикаций OpenAlex");
      } catch (e) {
        if (!papers.length) throw e;
        partial = true;
        break;
      }
      const before = ids.size;
      for (const x of data.results) {
        const key = x.id || x.title;
        if (!key || ids.has(key)) continue;
        ids.add(key);
        if (x.title) papers.push(x.title);
      }
      const total = data.meta?.count;
      if (Number.isFinite(total) && ids.size >= total) break;
      cursor = data.meta?.next_cursor;
      if (!cursor || visited.has(cursor) || before === ids.size) {
        partial = Number.isFinite(total) ? ids.size < total : !!cursor;
        break;
      }
    }
    return { stats, papers, partial };
  }
  if (mode === "scholar") {
    const id = googleScholarId(q);
    if (!id) throw Error("Введите ссылку Google Scholar или ID");
    const papers = [];
    let m,
      partial = false;
    for (let offset = 0; ; offset += 100) {
      let html;
      try {
        html = await get(
          "https://scholar.google.com/citations?user=" +
            id +
            "&hl=en&pagesize=100&cstart=" +
            offset,
          "Google Scholar",
          true,
        );
      } catch (e) {
        if (!m) throw e;
        partial = true;
        break;
      }
      if (!m) m = parseGoogleScholarMetrics(html);
      const rows = [
        ...html.matchAll(
          /<a\b[^>]*class=["'][^"']*\bgsc_a_at\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi,
        ),
      ].map((x) => decodeHtml(x[1]));
      if (offset && (!rows.length || rows.every((t) => papers.includes(t)))) {
        partial = true;
        break;
      }
      papers.push(...rows);
      if (
        rows.length < 100 ||
        /disabled[^>]*id="gsc_bpf_more"|id="gsc_bpf_more"[^>]*disabled/i.test(
          html,
        )
      )
        break;
    }
    return {
      papers,
      partial,
      stats: {
        name: m.name,
        id,
        source: "Google Scholar",
        count: partial ? null : papers.length,
        citations: m.citations[0],
        h: m.hIndex[0],
        i10: m.i10Index[0],
        years: m.citationsByYear,
        updated: m.updatedAt,
      },
    };
  }
  throw Error("Проверьте идентификатор автора");
}
module.exports = { profiles, decodeHtml };
