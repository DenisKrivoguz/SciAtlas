import { rotateJobs, compact, attach, candidates } from "./compact.cjs";
export { attach, candidates };
let seq = 0;
const pending = new Map();
window.sciReply = (id, ok, value) => {
  const entry = pending.get(id);
  if (!entry) return;
  pending.delete(id);
  if (ok) entry.resolve(value);
  else entry.reject(Error(value));
};
export function invoke(command, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    try {
      Sci.request(id, command, JSON.stringify(params));
    } catch (e) {
      pending.delete(id);
      reject(e);
    }
  });
}
export async function status() {
  return invoke("status");
}
export const cli = () => null;
export const ready = () => Sci.ready();
export const stop = () => Sci.release();
export const codex = async (prompt, signal, progress, web) => {
  signal.throwIfAborted();
  const answer = await invoke("ask", { prompt, web });
  signal.throwIfAborted();
  return answer;
};
export const local = async (signal, progress) => async (prompt, context) => {
  prompt = compact(prompt, context);
  signal.throwIfAborted();
  const page = context?.mode === "search";
  if (!page) progress("Qwen · готовлю ответ");
  let answer;
  try {
    answer = await invoke("infer", { prompt, page });
  } catch (error) {
    signal.throwIfAborted();
    throw Object.assign(error, { modelFailure: true });
  }
  signal.throwIfAborted();
  return answer;
};
export const mobile = true;
export const cursor = (input, jobs) => rotateJobs(localStorage, input, jobs);
export async function fetchPage(src, signal) {
  const r = await fetch(src, { signal });
  if (!r.ok) throw Error();
  const mime = (r.headers.get("Content-Type") || "text/html").split(";")[0];
  const data = await r.text();
  const srcUrl = r.headers.get("X-Source") || src;
  if (r.headers.has("X-Letter-Text"))
    return {
      mime: "text/html",
      data:
        "<pre>" +
        data
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;") +
        "</pre>",
      src: srcUrl,
    };
  return { mime, data, src: srcUrl };
}
export async function photo(url) {
  try {
    const signal = AbortSignal.timeout(14000);
    let response = await fetch(url, { signal });
    if (response.headers.get("content-type")?.includes("html")) {
      const html = await response.text();
      const link = html.match(
        /<meta[^>]*?(?:og:image|twitter:image)["'][^>]*content=["']([^"']+)/i,
      )?.[1];
      if (!link) return "";
      response = await fetch(new URL(link, url), { signal });
    }
    const blob = await response.blob();
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(blob.type)) return "";
    return await new Promise((resolve) => {
      const f = new FileReader();
      f.onload = () => resolve(f.result);
      f.onerror = () => resolve("");
      f.readAsDataURL(blob);
    });
  } catch {
    return "";
  }
}

export async function stayPage(url, signal) {
  signal.throwIfAborted();
  const raw = await invoke("stayPage", { url });
  signal.throwIfAborted();
  return JSON.parse(raw);
}
