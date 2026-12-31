// Feed the reader as soon as one source answers. Keep network workers independent
// of inference, but never start an unbounded number of requests.
async function* completed(tasks, signal, parallel = 3) {
  const running = new Map();
  let next = 0;
  try {
    while (running.size || next < tasks.length) {
      signal.throwIfAborted();
      while (running.size < parallel && next < tasks.length) {
        const id = next++;
        running.set(
          id,
          Promise.resolve()
            .then(tasks[id])
            .then(
              (rows) => ({ id, rows }),
              () => ({ id, failed: true, rows: [] }),
            ),
        );
      }
      const result = await Promise.race(running.values());
      signal.throwIfAborted();
      running.delete(result.id);
      yield result;
    }
  } finally {
    running.clear();
  }
}
function topicQueries(input, job, base) {
  const topics = [
    ...new Set(
      [input.q, ...(input.topics || [])].map((t) => t?.trim()).filter(Boolean),
    ),
  ];
  const year = (job.from || input.from)?.slice(0, 4);
  const local = require("./topicMatch.cjs");
  const translated = topics.map((t) => local.nativeTopic(t, job.code) || t);
  const priority = [];
  const formats =
    job.code === "RU"
      ? {
          онлайн: "конференция онлайн-доклад",
          заочно: "заочное участие публикация тезисов",
          очно: "очная конференция",
        }
      : {
          онлайн: "conference virtual presentation call for abstracts",
          заочно: "conference publication without presentation",
          очно: "in-person conference call for papers",
        };
  for (const mode of input.participation === "remote"
    ? ["онлайн", "заочно"]
    : [input.participation]) {
    if (formats[mode])
      priority.push(
        [job.country, translated[0], formats[mode], year]
          .filter(Boolean)
          .join(" "),
      );
  }
  if (job.code === "RU") {
    for (const t of topics)
      priority.push(
        t + " конференция " + year + " информационное письмо",
        t + " " + year + " site:ru filetype:pdf",
      );
  } else {
    for (const t of translated) {
      const phrase = {
        CN: "征文通知",
        VN: "mời viết bài hội nghị",
        KZ: "ғылыми конференция",
        UZ: "ilmiy anjuman",
      }[job.code];
      if (phrase) priority.push([t, phrase, year].join(" "));
    }
  }
  // Alternate broad searches with scoped queries. A missed term must not
  // exclude a whole discipline from the search.
  const queries = [];
  for (let i = 0; i < Math.max(priority.length, base.length); i++)
    queries.push(priority[i], base[i]);
  return [...new Set(queries.filter(Boolean))];
}
async function* stream(
  job,
  input,
  signal,
  tasks,
  read,
  valid,
  seen = new Set(),
  pages = new Set(),
) {
  const { expand, kindOf } = require("./discover.cjs");

  let answered = false;
  let checked = 0;
  for await (const { rows, failed } of completed(tasks, signal)) {
    if (failed) continue;
    answered = true;
    const batch = [];
    for (const row of rows) {
      if (!row?.url || !valid(row.url)) continue;
      let u;
      try {
        u = new URL(row.url);
      } catch {
        continue;
      }
      if (!/^https?:$/.test(u.protocol) || u.username || u.password) continue;
      u.hash = "";
      if (seen.has(u.href)) continue;
      const text = row.title + " " + row.summary;
      if (
        !kindOf(text) &&
        !/call for papers|\bCFP\b|征文|ақпараттық хат|чтения|информационное письмо|IEEE|mời viết bài|thông báo số|научные мероприятия/iu.test(
          text,
        )
      )
        continue;
      seen.add(u.href);
      batch.push({ ...row, url: u.href });
    }
    let count = 0;
    for await (const part of expand(batch, signal, input, read, pages)) {
      count = part.checked;
      yield {
        ...part,
        checked: checked + part.checked,
        total: checked + part.total,
      };
    }
    checked += count;
  }
  if (!answered && !seen.size)
    throw Error("Источники недоступны. Проверьте сеть.");
}
// No page content, profile fields or abstracts are sent for reformulation.
// Only short topic synonyms can be appended to fixed conference queries.
async function refine(input, job, ask, signal) {
  const { english } = require("./discover.cjs");
  const topics = (input.topics || [])
    .map((t) => (Object.hasOwn(english, t) ? english[t] : t))
    .filter((t) => typeof t === "string" && /^[\p{L} -]{2,60}$/u.test(t));
  if (!topics.length) return [];
  const prompt =
    'Дай до трёх английских поисковых синонимов научных тем. Только JSON {"terms":["term"]}. Без сайтов и дат. Темы: ' +
    topics.slice(0, 6).join(", ");
  const raw = await ask(prompt, { mode: "search", input, job, refine: true });
  signal.throwIfAborted();
  const parsed = JSON.parse(
    raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1),
  );
  if (!Array.isArray(parsed.terms)) return [];
  const safe = parsed.terms.filter(
    (t) =>
      typeof t === "string" &&
      /^[a-zA-Z][a-zA-Z -]{1,48}$/.test(t) &&
      !/\b(?:AND|OR|NOT|term|topic|site|http|www)\b/i.test(t),
  );
  const country = new Intl.DisplayNames("en", { type: "region" }).of(job.code);
  return [
    ...new Set(
      safe.map((t) =>
        t
          .trim()
          .toLowerCase()
          .replace(/^dzz$/, "earth observation")
          .replace(/^gis$/, "geographic information systems"),
      ),
    ),
  ]
    .slice(0, 3)
    .map((t) =>
      [
        country,
        t,
        input.from.slice(0, 4),
        "scientific conference call for papers",
      ].join(" "),
    );
}
module.exports = { stream, topicQueries, completed, refine };
