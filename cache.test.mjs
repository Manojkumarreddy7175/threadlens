import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { cacheKey, readCached, saveCached, isCacheable } from "./cache.mjs";
import { createHandler } from "./server.mjs";

const tempDir = async () =>
  pathToFileURL((await mkdtemp(join(tmpdir(), "threadlens-"))) + "/");
const answer = {
  mode: "agent",
  picks: [{ name: "OnePlus 13", evidence: [] }],
  tips: [],
  sources: [],
  warnings: [],
};

test("questions that differ only in case, spacing or punctuation share a cache entry", () => {
  assert.equal(
    cacheKey("Which phone, under ₹50,000?"),
    cacheKey("  which PHONE under ₹50 000 "),
  );
});

test("saved answers are read back, and only finished agent answers are cacheable", async () => {
  const dir = await tempDir();
  await saveCached(dir, "Which phone?", answer);
  const hit = await readCached("which phone", { cacheDir: dir });
  assert.equal(hit.cached, true);
  assert.equal(hit.picks[0].name, "OnePlus 13");
  assert.equal(await readCached("another question", { cacheDir: dir }), null);
  assert.equal(isCacheable(answer), true);
  assert.equal(isCacheable({ ...answer, mode: "heuristic-fallback" }), false);
  assert.equal(isCacheable({ ...answer, picks: [] }), false);
});

test("runtime cache entries expire after a week but saved examples never do", async () => {
  const dir = await tempDir();
  await saveCached(dir, "Which phone?", answer);
  const realNow = Date.now;
  Date.now = () => realNow() + 8 * 24 * 3600 * 1000;
  try {
    assert.equal(await readCached("Which phone?", { cacheDir: dir }), null);
    assert.equal(
      (await readCached("Which phone?", { examplesDir: dir })).cached,
      true,
    );
  } finally {
    Date.now = realNow;
  }
});

test("server answers a saved example without calling any outside service", async (t) => {
  const examplesDir = await tempDir();
  await saveCached(examplesDir, "Which phone should I buy?", answer);
  const realFetch = globalThis.fetch;
  let outside = 0;
  t.mock.method(globalThis, "fetch", (url, options) => {
    if (String(url).startsWith("http://127.0.0.1"))
      return realFetch(url, options);
    outside++;
    return Promise.reject(new Error("no outside calls expected"));
  });
  const handle = createHandler(
    { MONID_API_KEY: "test-credential" },
    { examplesDir },
  );
  const response = await handle(
    new Request("http://localhost/research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "which phone should I buy" }),
    }),
  );
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.cached, true);
  assert.equal(outside, 0);
});
