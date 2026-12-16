const https = require("node:https");
const { isIPv4 } = require("node:net");
const { lookup } = require("node:dns").promises;
const { decodeHtml } = require("./profiles.cjs");
function publicAddress(ip) {
  if (!isIPv4(ip)) return false;
  const [a, b, c] = ip.split(".").map(Number);
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}
function previewUrl(html, base) {
  for (const [tag] of html.matchAll(/<meta\s+[^>]{1,2048}>/gi)) {
    if (
      !/(?:property|name)\s*=\s*["'](?:og:image(?::secure_url)?|twitter:image)["']/i.test(
        tag,
      )
    )
      continue;
    const src = tag.match(/content\s*=\s*["']([^"']+)["']/i)?.[1];
    if (src) return new URL(decodeHtml(src), base).href;
  }
}
async function fetchPage(src, signal, redirects = 2, docs = false) {
  const u = new URL(src);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    !u.hostname.includes(".") ||
    u.hostname.endsWith(".local")
  )
    throw Error();
  const { address } = await lookup(u.hostname, { family: 4 });
  if (!publicAddress(address)) throw Error();
  return new Promise((resolve, reject) => {
    const req = https.get(
      u,
      {
        signal,
        agent: false,
        family: 4,
        lookup: (_h, _o, cb) => cb(null, address, 4),
      },
      (res) => {
        res.on("error", reject);
        if (
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location &&
          redirects > 0
        ) {
          res.destroy();
          try {
            resolve(
              fetchPage(
                new URL(res.headers.location, u).href,
                signal,
                redirects - 1,
                docs,
              ),
            );
          } catch (e) {
            reject(e);
          }
          return;
        }
        const mime = (res.headers["content-type"] || "")
          .split(";")[0]
          .toLowerCase();
        if (
          res.statusCode !== 200 ||
          (!(docs && mime === "application/pdf") &&
            !/^image\/(jpeg|png|webp)$|^text\/html$/.test(mime))
        ) {
          res.destroy();
          reject(Error());
          return;
        }
        const chunks = [];
        let n = 0;
        res.on("data", (chunk) => {
          if ((n += chunk.length) > 3500000) {
            res.destroy();
            reject(Error());
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () =>
          resolve({ mime, data: Buffer.concat(chunks), src }),
        );
      },
    );
    req.on("error", reject);
  });
}
async function photo(src) {
  try {
    const signal = AbortSignal.timeout(11000);
    let p = await fetchPage(src, signal);
    if (p.mime === "text/html")
      p = await fetchPage(previewUrl(p.data.toString(), p.src), signal);
    if (p.mime.startsWith("image/"))
      return "data:" + p.mime + ";base64," + p.data.toString("base64");
  } catch {}
  return "";
}
module.exports = { fetchPage, photo, previewUrl, publicAddress };
