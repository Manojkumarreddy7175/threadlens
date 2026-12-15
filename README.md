# Threadlens

Ask a shopping question, such as “Which phone under ₹50,000 has a good camera and battery?” Threadlens searches public discussions, reads comments, and presents candidate products with supporting excerpts and source links. React 19 and Next.js 16 serve the UI and Node.js API routes. Credentials stay on the server.

## Project files

| Path | Purpose |
| --- | --- |
| README.md | Setup, architecture, deployment and validation |
| package.json | Node version and startup/test commands |
| .gitignore | Excludes local secrets, logs and installed packages |
| .env.example | Empty template for the local server credential |
| agent.mjs | LLM tool-calling loop, citation verification, fallback |
| providers.mjs | Data sources: YouTube API, Hacker News, Reddit API, Monid fallback |
| config.mjs | List of settings read from the environment |
| cache.mjs | Saved answers for instant repeat questions |
| llm.mjs | OpenAI-compatible chat client (Ollama, Groq, Gemini, OpenRouter) |
| agent.test.mjs | Tests for the loop, verification, injection and fallback |
| eval/ | Question set, evaluation script (`npm run eval`) and model comparison (`npm run compare`) |
| .github/workflows/test.yml | CI: runs the tests on Node 22 and 24 |
| server.mjs | API routing, cache and concurrency limits |
| research.mjs | Monid schema mapping, YouTube and Reddit discovery, comment retrieval, ranking and evidence |
| api.mjs | Direct public post comment import |
| app/page.jsx | Question form, findings and optional comment import |
| app/globals.css | Responsive layout and typography |
| app/Report.jsx | Renders source coverage, recommendations and supporting comments |
| app/Import.jsx, app/findings.js, app/art.js | Pasted-comment analysis, post-link imports and page artwork |
| server.test.mjs | HTTP integration test with simulated Monid responses |

## How the agent works

Threadlens has two modes. If `LLM_BASE_URL` and `LLM_MODEL` are set, the **agent** runs. Otherwise the original **keyword pipeline** runs.

**Agent mode**

1. The browser sends the question to POST /research.
2. An LLM runs a tool-calling loop (`agent.mjs`). It chooses its own searches with `search_discussions` (Reddit, YouTube or Hacker News), rewrites the query when results are poor, and reads threads with `read_comments`. Each run is capped at 8 steps and 6 tool calls with a default time budget of 180 seconds.
3. The model returns up to three picks as JSON. Every quote must cite a comment id.
4. **Citation check:** the server confirms each quote really appears in the comment it cites. Quotes that do not match are removed and counted, and picks left with no valid evidence are dropped.
5. Comments are treated as untrusted data. The prompt tells the model to ignore instructions inside them, and the citation check stops fabricated evidence from reaching the report.
6. If the model fails (rate limit, invalid JSON, timeout), the server reuses the comments already read and falls back to the keyword ranking, so the visitor still gets an answer.
7. The response includes a step trace, which the page shows under “Agent steps”.

**Keyword mode (fallback)**

The server inspects free Monid endpoints, searches YouTube and Reddit, selects up to three discussions per platform, requests up to 50 comments from each, and ranks product mentions with English-language rules for praise, concerns and quoted prices. Comments can refer to old offers, and prices are commenter reports that need a current retailer check before purchase.

Direct post imports use POST /comments with the same operator credential. Pasting comments works entirely in the browser.

### Choosing a free LLM
Any OpenAI-compatible provider works, so you do not need a paid API. See `.env.example`. A local Ollama model costs nothing but only works on your own machine. A public deployment needs a hosted provider with a free tier (check its current limits and pick a model that supports tool calling). Set `LLM_BASE_URL`, `LLM_MODEL` and `LLM_API_KEY` as environment variables on Render.

### Low-token mode for free tiers
Free tiers cap tokens per minute and per day (Groq's `openai/gpt-oss-120b` allows about 8K per minute and 200K per day). The agent stays inside that budget by reading only `LLM_MAX_COMMENTS` comments per thread (default 12), showing the model short excerpts, using at most 6 tool calls, and waiting then retrying when the provider answers "rate limited". Set `LLM_REASONING_EFFORT=low` for Groq's gpt-oss models to cut tokens and latency further. Quotes are still verified against the full comment text.

### Data sources
The agent chooses its sources from your settings (see `.env.example`):

| Source | How it works | Cost and limits |
| --- | --- | --- |
| YouTube | Official Data API when `YOUTUBE_API_KEY` is set, otherwise Monid | Free key. Searches cost about 100 quota units each, so roughly 100 searches per day on the default quota |
| Hacker News | Free Algolia API, always on, no key | Free. Best for tech products |
| Reddit | Official API when `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET` are set, otherwise Monid | Reddit now requires manual approval for new apps |
| Monid | Optional fallback for YouTube and Reddit | Free endpoints can take several minutes per call |

### Saved results (because the free data service is slow)
Monid's free search endpoints can take two to four minutes per call, which is too slow for a live demo. Threadlens therefore saves finished answers. `npm run warm` generates answers for the example buttons once (leave it running; it resumes if you stop it) into `examples/`. Commit that folder and the deployed site answers those questions instantly. Answers to other questions are saved in `.cache/` for seven days. Only finished agent answers with at least one verified pick are saved. Cached responses are marked `cached: true`.

### Troubleshooting slow or failing runs
If `diagnose` shows the Monid search lines timing out while the LLM lines are fast, the data service is the bottleneck. Raise `MONID_TIMEOUT_SECONDS` (default 30), try a shorter query with `DIAG_QUERY="phone"`, retry later, and check your Monid dashboard.

Run `npm run diagnose`. It times each stage (Monid connect, search and comments for Reddit and YouTube, then two LLM calls) and prints which one is slow or failing. An agent run needs about 4 to 6 model calls, so a slow model is the usual cause. Use a faster, non-reasoning model or raise `LLM_TIMEOUT_SECONDS` (per model call, default 120) and `LLM_TIME_LIMIT_SECONDS` (whole request, default 180). Failures are also logged to the server console with the step trace.

### Evaluation and cost
Every agent response reports model calls and tokens. Set `LLM_PRICE_IN` and `LLM_PRICE_OUT` (USD per million tokens, from your provider's pricing page) to also log an estimated cost per query.

`npm run eval` runs 12 questions through both modes and writes `eval/results-<model>.csv` and `.json` with answer rate, citation validity, fallback rate, steps, latency, tokens and cost. Fill the `human_ok` column by hand (1 = sensible top pick) to get a precision figure. Run it once per model, then `npm run compare` prints one table across models. Quote only numbers from your own runs.

The public shares the workspace’s Monid quotas. Each run sets maxCost to zero and uses a fixed free endpoint. The server admits up to six simultaneous API requests and sixteen request starts per minute per process. These limits reset on restart and apply independently to each replica. An upstream timeout can leave one platform missing from the report.

## Run locally

Use Node.js 22.9+ and npm. Run these commands in the repository root.

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm test
npm run dev
```

Open http://localhost:3000. To test a production build run `npm run build` followed by `npm start`. The server honors PORT.

Configure LLM_BASE_URL, LLM_MODEL and your model provider key plus YOUTUBE_API_KEY for live YouTube research. Monid is required for keyword mode and post-link imports. Never prefix credentials with NEXT_PUBLIC_. Restart after changing the environment.

## Appearance and storage

Choose System, Light or Dark in the header. System follows device appearance. The theme and saved reports are local to the current browser and origin. Clearing site data removes them. The seven-day server cache is separate. It requires writable persistent storage to survive redeployments.

## Hosting at threadlens.live

Connect this repository to a Node.js host with long-running HTTP support. Use `npm ci && npm test && npm run build` for the build and `npm start` to serve the app. Configure server secrets using the hosting dashboard. Check /healthz and test a real question on the staging URL before adding the domain and applying the DNS records from the host. Static export cannot run the research endpoints.

## Regional searches

Select a search market in the question form. India is the initial browser selection and the browser remembers later choices. Set YOUTUBE_REGION_CODE=IN in .env for the server default and CLI tools. Threadlens adds the country to discussion queries and uses regionCode for official YouTube searches. The region describes the target market and cannot establish where an individual commenter lives. Cached results and browser saves are separated by market.

When the model produces no verified picks despite reading comments, the agent can use one additional model call within its time budget. Agent steps shows the re-cite result and the report warns about quotes that failed to match their cited comments.
