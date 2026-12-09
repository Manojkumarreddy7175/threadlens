# Threadlens

Ask a shopping question, such as “Which phone under ₹50,000 has a good camera and battery?” Threadlens searches public discussions, reads comments, and presents candidate products with supporting excerpts and source links. This distribution runs as a standalone Node web service. All visitors use the operator’s Monid account through the backend.

## Project files

| Path | Purpose |
| --- | --- |
| README.md | Setup, architecture, deployment and validation |
| package.json | Node version and startup/test commands |
| .gitignore | Excludes local secrets, logs and installed packages |
| .env.example | Empty template for the local server credential |
| server.mjs | HTTP entry point, public asset allowlist, API routing, request and concurrency limits |
| research.mjs | Monid schema mapping, YouTube and Reddit discovery, comment retrieval, ranking and evidence |
| api.mjs | Direct public post comment import |
| public/index.html | Question form, findings and optional comment import |
| public/style.css | Responsive layout and typography |
| public/research.js | Submits questions and renders source coverage, recommendations and supporting comments |
| public/app.js | Pasted-comment analysis, post-link imports and page artwork |
| server.test.mjs | HTTP integration test with simulated Monid responses |

## How the agent works

1. The browser sends the question to the same site's POST /research route.
2. The server reads MONID_API_KEY from its runtime environment. It inspects free Monid endpoints, builds the inputs they require, and runs searches on YouTube and Reddit.
3. For each platform, it selects up to three discussions and requests up to 50 comments from each. It tries a compact Reddit query for a product and budget and can retry when no discussions match.
4. The English-language ranking rules group product mentions, detect praise and concerns, and compare quoted prices with the budget. The report shows source coverage, sample sizes and links. Comments can refer to old offers. Prices are commenter reports and need a current retailer check before purchase.
5. Direct post imports use POST /comments with the same operator credential. Pasting comments works entirely in the browser.

The public shares the workspace’s Monid quotas. Each run sets maxCost to zero and uses a fixed free endpoint. The server admits up to six simultaneous API requests and sixteen request starts per minute per process. These limits reset on restart and apply independently to each replica. An upstream timeout can leave one platform missing from the report.

## Run locally

Install Node.js 24 LTS or another supported version with the --env-file-if-exists flag (22.9 or later). The app uses only built-in modules.

1. Extract the ZIP to an empty project folder. Open a terminal in the folder containing package.json.
2. Copy .env.example to .env. On Windows use the command below. Open .env in your editor and set MONID_API_KEY to your own key. Keep this value on the server. The Git ignore rules exclude .env.
3. Run the test and start the server.

```powershell
Copy-Item .env.example .env
npm test
npm start
```

Open http://localhost:4173. PORT overrides the default. Tests use simulated data and work without a live credential.

## Push to GitHub

Create an empty repository in your GitHub account. From the extracted source folder run the commands below, substituting the repository URL GitHub provides. Inspect git status before committing. The staged files should match the file inventory above.

```sh
git init -b main
git add .
git status --short
git commit -m "Add public Threadlens research app"
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-REPOSITORY.git
git push -u origin main
```

## Deploy to threadlens.live

1. In Render, choose **New → Web Service**, connect GitHub, select the repository and the main branch. Choose the Node runtime. Set the root directory to the directory containing package.json (blank when it is at repository root).
2. Set **Build Command** to `npm test` and **Start Command** to `npm start`. Choose the instance plan you want. Render supplies PORT. Set the health check path to `/healthz`.
3. In **Environment**, set `MONID_API_KEY` once to your real Monid key. Set `NODE_VERSION` to a supported version, for example `24`. Save and deploy. The app serves only the four allowlisted public assets. The backend alone sends the key to Monid.
4. Visit your onrender.com address in a private browser window. Ask the ₹50,000 question. Confirm that the report shows retrieved comments and opens the linked evidence. A 503 setup message means the running service is missing the environment variable.
5. Under **Settings → Custom Domains**, add `threadlens.live`. At the domain’s DNS provider, apply the exact records Render displays for the apex and www host. Return to Render and verify the domain. Once TLS is ready, repeat the private-window test at https://threadlens.live.
6. For later changes, push a commit to the linked branch. With automatic deploys enabled, Render runs the tests and deploys the update. To rotate your Monid key, update the environment variable and redeploy.

See the [Render web service guide](https://render.com/docs/deploy-node-express-app), [environment settings](https://render.com/docs/configure-environment-variables), [custom domain guide](https://render.com/docs/custom-domains), and [Monid API guide](https://monid.ai/docs/guide/quickstart-api).
