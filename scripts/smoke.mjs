import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { randomUUID } from "node:crypto";

const port = String(20000 + Math.floor(Math.random() * 30000));
const secret = randomUUID();
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port],
  {
    env: { ...process.env, MONID_API_KEY: secret },
    stdio: "inherit",
  },
);
const request = (path, options) =>
  fetch("http://127.0.0.1:" + port + path, options);
try {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw Error("Next.js exited early");
    if (
      await request("/healthz")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await wait(150);
  }
  assert.equal(await (await request("/healthz")).text(), "ok");
  const html = await (await request("/")).text();
  for (const text of [
    "Color theme",
    "Light",
    "Dark",
    "System",
    "Manoj Kumar Reddy",
    "Research",
  ])
    assert.ok(html.includes(text), text);
  assert.ok(!html.includes(secret));
  for (const path of ["/.env", "/server.mjs", "/examples/README.md"])
    assert.equal((await request(path)).status, 404);
  for (const path of ["/research", "/comments"]) {
    const r = await request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error, "Invalid JSON.");
  }
  console.log("Production page, private files and API handlers passed.");
} finally {
  server.kill();
}
