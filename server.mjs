import http from "node:http";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {research} from "./research.mjs";
import {comments} from "./api.mjs";

const assets = new Map([
  ["/", ["index.html", "text/html"]],
  ["/style.css", ["style.css", "text/css"]],
  ["/app.js", ["app.js", "text/javascript"]],
  ["/research.js", ["research.js", "text/javascript"]]
]);
const routes = new Map([["/research", research], ["/comments", comments]]);

export function createServer(env = process.env) {
  let active = 0;
  const starts = [];
  return http.createServer(async (req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    function fail(status, error) {
      res.writeHead(status, {"Content-Type":"application/json", "Cache-Control":"no-store"});
      res.end(JSON.stringify({error}));
    }
    try {
      res.setHeader("X-Content-Type-Options", "nosniff");
      if (req.method === "GET" && path === "/healthz") {
        res.writeHead(200).end("ok");
        return;
      }
      if (req.method === "GET" && assets.has(path)) {
        const [name, type] = assets.get(path);
        const content = await readFile(new URL("./public/" + name, import.meta.url));
        res.writeHead(200, {"Content-Type": type + "; charset=utf-8"}).end(content);
        return;
      }
      if (!routes.has(path)) return fail(404, "Page not found.");
      if (req.method !== "POST") return fail(405, "Use POST.");
      if (!req.headers["content-type"]?.startsWith("application/json")) return fail(415, "Use JSON.");
      if (!env.MONID_API_KEY?.trim()) return fail(503, "Live research is awaiting operator setup.");
      let bytes = 0;
      const chunks = [];
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 8192) return fail(413, "Request too large.");
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks).toString();
      try { JSON.parse(body); } catch { return fail(400, "Invalid JSON."); }
      const now = Date.now();
      while (starts.length && starts[0] <= now - 60000) starts.shift();
      if (active >= 6 || starts.length >= 16) return fail(429, "Research is busy. Try again in a minute.");
      starts.push(now);
      active++;
      try {
        const request = new Request("http://localhost"+path, {method:"POST", body, headers:{"Content-Type":"application/json"}});
        const response = await routes.get(path)(request, {MONID_API_KEY:env.MONID_API_KEY.trim()});
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(await response.text());
      } finally { active--; }
    } catch { if (!res.headersSent) fail(500, "The server could not complete the request."); else res.end(); }
  });
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  createServer().listen(Number(process.env.PORT || 4173), "0.0.0.0");
}
