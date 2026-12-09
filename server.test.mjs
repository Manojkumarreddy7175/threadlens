import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import {createServer} from "./server.mjs";

test("anonymous UI and both live routes use only the operator credential", async t => {
  const localFetch = globalThis.fetch;
  const key = "local-test-credential";
  const upstream = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.headers.Authorization, "Bearer " + key);
    const data = JSON.parse(options.body);
    upstream.push(data.endpoint);
    const search = data.endpoint.endsWith("/search");
    if (url.endsWith("/inspect")) {
      const field = search ? "query" : "url";
      return Response.json({price:{amount:{value:0}}, input:{body:{properties:{[field]:{type:"string"}},required:[field]}}});
    }
    assert.equal(data.maxCost, 0);
    const output = search ? [{id:"abc123",title:"Phone discussion"}] : [
      {id:"1",text:"Happy OnePlus 13 user here."},
      {id:"2",text:"I sold my old phone for 8k and bought OnePlus 13."},
      {id:"3",text:"I recently upgraded to OnePlus 13 at the price of 48k."}
    ];
    return Response.json({status:"COMPLETED",output});
  });
  const env = {MONID_API_KEY:key};
  const server = createServer(env);
  server.listen(0, "127.0.0.1");
  await once(server,"listening");
  t.after(() => {server.closeAllConnections();server.close();});
  const base = "http://127.0.0.1:" + server.address().port;
  const post = (route, body, headers={}) => localFetch(base+route,{method:"POST",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(body)});
  for(const path of ["/","/app.js","/research.js","/style.css"]) {
    const r = await localFetch(base+path); assert.equal(r.status,200);
    assert.doesNotMatch(await r.text(),/local-test-credential|type="password"|research-key/);
  }
  for(const path of ["/.env","/server.mjs"]) assert.equal((await localFetch(base+path)).status,404);
  let r = await post("/research",{question:"Which phone under 50k?"});
  assert.equal(r.status,200);const report=await r.json();
  assert.equal(report.sources.length,2);assert.equal(report.picks[0].price,48000);
  r = await post("/comments",{url:"https://youtu.be/abc123"},{authorization:"Bearer visitor-value"});
  assert.equal(r.status,200);assert.equal((await r.json()).length,3);
  assert.ok(upstream.includes("/free/youtube/comments"));assert.ok(upstream.includes("/free/reddit/comments"));
  env.MONID_API_KEY="";
  assert.equal((await post("/research",{question:"Which phone under 50k?"})).status,503);
});
