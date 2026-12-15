// Times every stage of a research request so you can see what is slow or failing.
// Usage: npm run diagnose        (optional: DIAG_QUERY="phone" npm run diagnose)
import {buildProviders, LABELS} from "../providers.mjs";
import {chat, llmConfigured} from "../llm.mjs";
import {pickEnv} from "../config.mjs";

const env = pickEnv(process.env);
const query = process.env.DIAG_QUERY || "best phone under 50000";
const results = [];

async function step(label, fn) {
  const started = Date.now();
  try {
    const value = await fn();
    const seconds = (Date.now() - started) / 1000;
    results.push({label, seconds, ok: true});
    console.log("OK   " + label.padEnd(34) + seconds.toFixed(1).padStart(6) + "s" + (value?.note ? "  " + value.note : ""));
    return value;
  } catch (error) {
    const seconds = (Date.now() - started) / 1000;
    results.push({label, seconds, ok: false});
    console.log("FAIL " + label.padEnd(34) + seconds.toFixed(1).padStart(6) + "s  " + error.message);
  }
}

if (!llmConfigured(env)) { console.error("LLM_BASE_URL and LLM_MODEL are missing from .env"); process.exit(1); }

const providers = buildProviders(env);
const via = {
  youtube: env.YOUTUBE_API_KEY ? "official API" : env.MONID_API_KEY ? "Monid (slow)" : "",
  reddit: env.REDDIT_CLIENT_ID ? "official API" : env.MONID_API_KEY ? "Monid (slow)" : "",
  hackernews: "free API"
};
console.log("Test query: " + query + "\nSources: " + Object.keys(providers).map(n => LABELS[n] + " via " + via[n]).join(", ") + "\n");

for (const [network, provider] of Object.entries(providers)) {
  const name = LABELS[network];
  const posts = await step(name + ": search", async () => {
    const found = await provider.search(query);
    return Object.assign(found, {note: found.length + " threads"});
  });
  if (posts?.length) await step(name + ": read comments", async () => {
    const texts = await provider.comments(posts[0], 12);
    return {note: texts.length + " comments"};
  });
}

await step("LLM: plain reply", async () => {
  const message = await chat({messages: [{role: "user", content: "Reply with the single word OK."}]}, env, 120000);
  return {note: "tokens in/out " + (message.usage?.prompt_tokens ?? "?") + "/" + (message.usage?.completion_tokens ?? "?")};
});
await step("LLM: tool call", async () => {
  const tools = [{type: "function", function: {name: "search", description: "Search", parameters: {type: "object", properties: {query: {type: "string"}}, required: ["query"]}}}];
  const message = await chat({messages: [{role: "user", content: "Use the search tool to look up: best phone under 50000"}], tools}, env, 120000);
  if (!message.tool_calls?.length) throw new Error("The model did not call the tool. Pick a model that supports function calling.");
  return {note: "tool call returned"};
});

const llm = results.filter(r => r.label.startsWith("LLM") && r.ok).map(r => r.seconds);
const slowest = Math.max(0, ...llm);
console.log("\nHints:");
if (results.some(r => !r.ok)) console.log("- Fix the FAIL lines first. They show which service errors.");
if (slowest > 20) console.log("- Each model call takes about " + slowest.toFixed(0) + "s and an agent run needs 4-6 of them. Use a faster, non-reasoning model, or raise LLM_TIME_LIMIT_SECONDS (default 180).");
if (results.some(r => !r.label.startsWith("LLM") && r.seconds > 20)) console.log("- A data source took over 20s. Monid's free endpoints are often this slow. Add YOUTUBE_API_KEY to use the fast official API.");
if (!results.some(r => !r.ok) && slowest <= 20) console.log("- Everything looks healthy. Start the app and try the full question.");
