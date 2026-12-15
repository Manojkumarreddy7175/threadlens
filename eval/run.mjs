// Compares the keyword baseline with the LLM agent on a fixed question set.
// Usage: npm run eval     (needs LLM_BASE_URL and LLM_MODEL; the keyword baseline also needs MONID_API_KEY)
// Results are saved per model (eval/results-<model>.csv/json) so you can run several models,
// then compare them with: npm run compare
// Fill the human_ok column by hand (1 = sensible top pick) to get a precision figure.
import {readFile, writeFile} from "node:fs/promises";
import {research} from "../research.mjs";
import {agentResearch} from "../agent.mjs";
import {pickEnv} from "../config.mjs";
import {llmConfigured} from "../llm.mjs";

const questions = JSON.parse(await readFile(new URL("./questions.json", import.meta.url)));
const env = pickEnv(process.env);
if (!llmConfigured(env)) {
  console.error("Set LLM_BASE_URL and LLM_MODEL first (see .env.example).");
  process.exit(1);
}
const hasBaseline = Boolean(env.MONID_API_KEY); // the keyword baseline still uses Monid
const pause = ms => new Promise(r => setTimeout(r, ms));

async function measure(system, handler, question) {
  const started = Date.now();
  const response = await handler(new Request("http://localhost/research", {method: "POST", body: JSON.stringify({question})}), env);
  const body = await response.json();
  const usage = body.usage || {};
  return {
    question, system, model: system === "agent" ? env.LLM_MODEL : "keyword-rules",
    status: response.status, mode: body.mode || "heuristic",
    top_pick: body.picks?.[0]?.name || "", picks: body.picks?.length || 0,
    evidence: (body.picks || []).reduce((n, p) => n + p.evidence.length, 0),
    quotes_kept: body.verification?.kept ?? "", quotes_dropped: body.verification?.dropped ?? "",
    steps: body.trace?.length ?? "", llm_calls: usage.llm_calls ?? "",
    prompt_tokens: usage.prompt_tokens ?? "", completion_tokens: usage.completion_tokens ?? "",
    cost_usd: usage.cost_usd ?? "", seconds: +((Date.now() - started) / 1000).toFixed(1), human_ok: ""
  };
}

const rows = [];
for (const [i, question] of questions.entries()) {
  console.log(`(${i + 1}/${questions.length}) ${question}`);
  if (hasBaseline) { rows.push(await measure("baseline", research, question)); await pause(1500); }
  rows.push(await measure("agent", agentResearch, question));
  await pause(Number(process.env.EVAL_PAUSE_SECONDS || 15) * 1000); // free tiers limit tokens per minute
}

const agent = rows.filter(r => r.system === "agent");
const base = rows.filter(r => r.system === "baseline");
const sum = (list, key) => list.reduce((n, r) => n + (Number(r[key]) || 0), 0);
const median = list => { const s = list.map(r => r.seconds).sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0; };
const kept = sum(agent, "quotes_kept"), dropped = sum(agent, "quotes_dropped");
const priced = agent.filter(r => r.cost_usd !== "");
const summary = {
  model: env.LLM_MODEL,
  questions: questions.length,
  baseline_answered: base.filter(r => r.picks > 0).length,
  agent_answered: agent.filter(r => r.picks > 0).length,
  agent_fell_back: agent.filter(r => r.mode === "heuristic-fallback").length,
  citation_validity: kept + dropped ? +(kept / (kept + dropped)).toFixed(3) : null,
  median_seconds_baseline: median(base),
  median_seconds_agent: median(agent),
  avg_agent_steps: +(sum(agent, "steps") / Math.max(1, agent.length)).toFixed(1),
  avg_tokens_per_query: Math.round((sum(agent, "prompt_tokens") + sum(agent, "completion_tokens")) / Math.max(1, agent.length)),
  avg_cost_usd: priced.length ? +(sum(priced, "cost_usd") / priced.length).toFixed(5) : null
};
console.table(summary);

const slug = env.LLM_MODEL.replace(/[^\w.-]+/g, "_");
const csv = [Object.keys(rows[0]).join(","), ...rows.map(r => Object.values(r).map(v => '"' + String(v).replaceAll('"', '""') + '"').join(","))].join("\n");
await writeFile(new URL(`./results-${slug}.csv`, import.meta.url), csv);
await writeFile(new URL(`./results-${slug}.json`, import.meta.url), JSON.stringify({summary, rows}, null, 2));
console.log(`Wrote eval/results-${slug}.csv and .json`);
