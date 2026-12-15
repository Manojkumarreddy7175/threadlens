// Pre-computes answers for the example questions on the page so your live demo is instant.
// Slow data sources (Monid) can take minutes per call, so run this once and leave it going.
//   npm run warm          warms the example buttons from public/index.html
//   npm run warm -- --all also warms every question in eval/questions.json
// It skips questions that already have a saved answer, so you can stop and restart it.
import {readFile} from "node:fs/promises";
import {regionKey,marketCode} from "../regions.mjs";
import {examples} from "../app/examples.mjs";
import {agentResearch} from "../agent.mjs";
import {readCached, saveCached, isCacheable} from "../cache.mjs";
import {pickEnv} from "../config.mjs";
import {llmConfigured} from "../llm.mjs";

process.env.MONID_TIMEOUT_SECONDS ||= "420";
const env = pickEnv(process.env);
env.LLM_TIME_LIMIT_SECONDS = "1500";
if (!llmConfigured(env)) { console.error("Set LLM_BASE_URL and LLM_MODEL in .env first."); process.exit(1); }

const questions = examples.map(([,question])=>question);
if (process.argv.includes("--all")) questions.push(...JSON.parse(await readFile(new URL("../eval/questions.json", import.meta.url))));

const examplesDir = new URL("../examples/", import.meta.url);
let saved = 0;
for (const [i, question] of [...new Set(questions)].entries()) {
  const key=regionKey(question,marketCode(env.YOUTUBE_REGION_CODE));
  if (await readCached(key, {examplesDir})) { console.log(`skip  ${question}`); continue; }
  const started = Date.now();
  console.log(`run   ${question}`);
  const response = await agentResearch(new Request("http://localhost/research", {method: "POST", body: JSON.stringify({question})}), env);
  const data = await response.json();
  const minutes = ((Date.now() - started) / 60000).toFixed(1);
  if (response.ok && isCacheable(data)) { await saveCached(examplesDir, key, data); saved++; console.log(`  saved after ${minutes} min (${data.picks.length} picks)`); }
  else console.log(`  not saved after ${minutes} min: ${data.error || data.warnings?.[0] || "no verified picks"}`);
}
console.log(`Done. ${saved} new example(s) saved in examples/. Commit that folder so your deployed site can serve them instantly.`);
