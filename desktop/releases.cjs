// Public metadata only. Never accept a repository or a download URL from a renderer.
const repo = "DenisKrivoguz/SciAtlas";
const endpoint = "https://api.github.com/repos/" + repo + "/releases/latest";
const releaseBase = "https://github.com/" + repo + "/releases/";
const pattern = /^v?(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})$/;
function identify(data, current, target) {
  const match = pattern.exec(data?.tag_name),
    installed = pattern.exec(current);
  if (!match || !installed || data.draft || data.prerelease)
    throw Error("Некорректный выпуск");
  const version = match.slice(1).join(".");
  const diff = match
    .slice(1)
    .map((part, i) => Number(part) - Number(installed[i + 1]))
    .find((n) => n !== 0);
  if (!diff || diff < 0) return null;
  const name = "SciAtlas-" + version + "-" + target;
  const asset = data.assets?.find(
    (a) => a.name === name && a.state === "uploaded",
  );
  if (!asset) return { version, missing: true };
  const base = releaseBase + "download/" + match[0] + "/" + name;
  if (
    asset.browser_download_url !== base ||
    !/^sha256:[a-f0-9]{64}$/.test(asset.digest) ||
    !Number.isSafeInteger(asset.size) ||
    asset.size <= 0 ||
    asset.size > 500000000
  )
    throw Error("Не удалось проверить файл выпуска");
  return {
    name,
    version,
    size: asset.size,
    url: base,
    sha: asset.digest.slice(7),
  };
}
async function check(current, target, get = fetch) {
  const res = await get(endpoint, {
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "SciAtlas/" + current,
    },
  });
  if (!res.ok) throw Error("GitHub · " + res.status);
  return identify(await res.json(), current, target);
}
module.exports = { identify, check, endpoint };
