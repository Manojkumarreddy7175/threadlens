// Saves finished research so repeat questions are instant and cost no API calls.
// examples/  : answers you generate once with `npm run warm` and commit (never expire).
// .cache/    : answers saved while the server runs (expire after 7 days, not committed).
import {createHash} from "node:crypto";
import {readFile, writeFile, mkdir} from "node:fs/promises";

const WEEK_MS = 7 * 24 * 3600 * 1000;

export const cacheKey = question => String(question).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const fileName = question => createHash("sha256").update(cacheKey(question)).digest("hex").slice(0, 24) + ".json";

export async function readCached(question, {examplesDir, cacheDir} = {}) {
  for (const [dir, maxAge] of [[examplesDir, Infinity], [cacheDir, WEEK_MS]]) {
    if (!dir) continue;
    try {
      const entry = JSON.parse(await readFile(new URL(fileName(question), dir)));
      if (Date.now() - Date.parse(entry.saved_at) <= maxAge) return {...entry.response, cached: true, cached_at: entry.saved_at};
    } catch { /* not cached */ }
  }
  return null;
}

// Only finished agent answers with at least one verified pick are worth keeping.
export const isCacheable = data => data?.mode === "agent" && Array.isArray(data.picks) && data.picks.length > 0;

export async function saveCached(dir, question, response) {
  await mkdir(dir, {recursive: true});
  await writeFile(new URL(fileName(question), dir), JSON.stringify({question, saved_at: new Date().toISOString(), response}));
}
