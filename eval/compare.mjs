// Prints one table comparing every model you have evaluated: npm run compare
import {readdir, readFile} from "node:fs/promises";

const dir = new URL("./", import.meta.url);
const files = (await readdir(dir)).filter(f => /^results-.*\.json$/.test(f));
if (!files.length) { console.error("No eval/results-*.json files yet. Run npm run eval first."); process.exit(1); }
const table = [];
for (const file of files) {
  const {summary, rows} = JSON.parse(await readFile(new URL(file, dir)));
  const agent = rows.filter(r => r.system === "agent" && r.human_ok !== "");
  table.push({
    model: summary.model,
    answered: summary.agent_answered + "/" + summary.questions,
    fell_back: summary.agent_fell_back,
    citation_validity: summary.citation_validity,
    precision_human: agent.length ? +(agent.filter(r => r.human_ok === "1").length / agent.length).toFixed(2) : "n/a",
    median_seconds: summary.median_seconds_agent,
    avg_tokens: summary.avg_tokens_per_query,
    avg_cost_usd: summary.avg_cost_usd
  });
}
console.table(table);
