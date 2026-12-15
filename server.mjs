import { pathToFileURL } from "node:url";
import { research } from "./research.mjs";
import { comments } from "./api.mjs";
import { agentResearch } from "./agent.mjs";
import { llmConfigured } from "./llm.mjs";
import { marketCode, regionKey } from "./regions.mjs";
import { pickEnv } from "./config.mjs";
import { readCached, saveCached, isCacheable } from "./cache.mjs";

const fail = (status, error) =>
  Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
const limitKey = Symbol.for("threadlens.rateLimit");
const limits = (globalThis[limitKey] ??= { starts: [], active: 0 });

export function createHandler(env, dirs = {}) {
  return async function handle(req) {
    const path = new URL(req.url).pathname;
    if (!["/research", "/comments"].includes(path))
      return fail(404, "Not found.");
    if (req.method !== "POST") return fail(405, "Use POST.");
    if (!req.headers.get("content-type")?.startsWith("application/json"))
      return fail(415, "Send JSON.");
    const agent = path === "/research" && llmConfigured(env);
    if (!agent && !env.MONID_API_KEY?.trim())
      return fail(503, "Live research is awaiting operator setup.");
    const chunks = [];
    let size = 0,
      parsed;
    try {
      for await (const part of req.body ?? []) {
        size += part.length;
        if (size > 8192) return fail(413, "Request too large.");
        chunks.push(part);
      }
      parsed = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return fail(400, "Invalid JSON.");
    }
    const question =
      path === "/research" &&
      typeof parsed?.question === "string" &&
      parsed.question;
    const requested = parsed?.region ?? env.YOUTUBE_REGION_CODE;
    const region = marketCode(requested);
    if (question && requested && !region)
      return fail(400, "Choose a supported region.");
    const cacheQuestion = regionKey(question, region);
    if (question) {
      const hit = await readCached(cacheQuestion, dirs);
      if (hit)
        return Response.json(hit, { headers: { "Cache-Control": "no-store" } });
    }
    const now = Date.now();
    while (limits.starts[0] <= now - 60000) limits.starts.shift();
    if (limits.active >= 6 || limits.starts.length >= 16)
      return fail(429, "Research is busy. Try again in a minute.");
    limits.starts.push(now);
    limits.active++;
    try {
      const run = agent
        ? agentResearch
        : path === "/comments"
          ? comments
          : research;
      const clean = new Request("http://localhost" + path, {
        method: "POST",
        body: JSON.stringify(parsed),
        headers: { "Content-Type": "application/json" },
      });
      const response = await run(clean, {
        ...pickEnv(env),
        YOUTUBE_REGION_CODE: region,
      });
      if (dirs.cacheDir && question && response.ok) {
        try {
          const data = await response.clone().json();
          if (isCacheable(data))
            await saveCached(dirs.cacheDir, cacheQuestion, data);
        } catch {
          /* Read-only deployments can still return the report. */
        }
      }
      return response;
    } catch {
      return fail(500, "The server could not complete the request.");
    } finally {
      limits.active--;
    }
  };
}

export const handle = createHandler(process.env, {
  examplesDir: pathToFileURL(process.cwd() + "/examples/"),
  cacheDir: pathToFileURL(process.cwd() + "/.cache/"),
});
