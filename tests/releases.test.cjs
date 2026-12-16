const test = require("node:test");
const assert = require("node:assert/strict");
const { identify, check, endpoint } = require("../desktop/releases.cjs");
const name = "SciAtlas-0.10.0-win-x64.zip";
const asset = {
  name,
  state: "uploaded",
  size: 500,
  digest: "sha256:" + "a".repeat(64),
  browser_download_url:
    "https://github.com/DenisKrivoguz/SciAtlas/releases/download/v0.10.0/" +
    name,
};
const data = { tag_name: "v0.10.0", assets: [asset] };
test("Release selection respects version, platform and exact asset", async () => {
  const selected = await check("0.6.0", "win-x64.zip", async (u) => {
    assert.equal(u, endpoint);
    return { ok: true, json: async () => data };
  });
  assert.equal(selected.version, "0.10.0");
  assert.equal(selected.name, name);
  assert.equal(identify(data, "0.10.0", "win-x64.zip"), null);
  assert.equal(identify(data, "1.0.0", "win-x64.zip"), null);
  assert.equal(identify(data, "0.6.0", "mac-arm64.zip").missing, true);
});
test("Reject drafts, foreign links and missing checksums", async () => {
  for (const bad of [
    { draft: true },
    { prerelease: true },
    { tag_name: "0.11.0-beta" },
    {
      assets: [
        { ...asset, browser_download_url: "https://example.org/unsafe" },
      ],
    },
    { assets: [{ ...asset, digest: null }] },
  ])
    assert.throws(() => identify({ ...data, ...bad }, "0.6.0", "win-x64.zip"));
  await assert.rejects(
    check("0.6.0", "win-x64.zip", async () => ({ ok: false, status: 404 })),
  );
});
