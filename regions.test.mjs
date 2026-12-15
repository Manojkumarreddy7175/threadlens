import test from "node:test";
import assert from "node:assert/strict";
import { agentResearch } from "./agent.mjs";
import { createHandler } from "./server.mjs";
import { localQuery, regionKey } from "./regions.mjs";

test("region changes the query and cache and rejects invalid overrides", async () => {
  assert.equal(localQuery("phones India", "IN"), "phones India");
  assert.equal(localQuery("phones", "GB"), "phones United Kingdom");
  assert.notEqual(regionKey("camera", "IN"), regionKey("camera", "US"));
  const req = new Request("http://localhost/research", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: "phones", region: "INVALID" }),
  });
  assert.equal(
    (await createHandler({ MONID_API_KEY: "mock" })(req)).status,
    400,
  );
});

for (const real of [true, false])
  test(
    "India search retries empty picks and " +
      (real ? "retains exact" : "rejects fabricated") +
      " evidence",
    async (t) => {
      const text = "I use the Pixel 9 and love its camera.";
      const seen = [];
      t.mock.method(globalThis, "fetch", async (url) => {
        const u = new URL(url);
        if (u.pathname.endsWith("/search")) {
          seen.push([
            u.searchParams.get("regionCode"),
            u.searchParams.get("q"),
          ]);
          return Response.json({
            items: [{ id: { videoId: "vid1" }, snippet: { title: "Review" } }],
          });
        }
        return Response.json({
          items: [
            {
              snippet: { topLevelComment: { snippet: { textOriginal: text } } },
            },
          ],
        });
      });
      const call = (name, args) => ({
        tool_calls: [
          {
            id: name,
            type: "function",
            function: { name, arguments: JSON.stringify(args) },
          },
        ],
      });
      const replies = [
        call("search_discussions", {
          network: "youtube",
          query: "camera phones",
        }),
        call("read_comments", { network: "youtube", post_id: "vid1" }),
        { content: '{"picks":[]}' },
        {
          content: JSON.stringify({
            picks: [
              {
                name: "Pixel 9",
                evidence: [
                  {
                    cid: "c1",
                    quote: real
                      ? text
                      : "This phone takes amazing landscape photos.",
                  },
                ],
              },
            ],
          }),
        },
      ];
      const request = new Request("http://localhost/research", {
        method: "POST",
        body: JSON.stringify({ question: "Best camera phone?" }),
      });
      const data = await (
        await agentResearch(
          request,
          { YOUTUBE_API_KEY: "mock", YOUTUBE_REGION_CODE: "IN" },
          { chat: async () => replies.shift() },
        )
      ).json();
      assert.deepEqual(seen, [["IN", "camera phones India"]]);
      assert.equal(data.picks.length, Number(real));
      assert.equal(data.verification.dropped, Number(!real));
      assert.equal(data.warnings.length, Number(!real));
      assert.match(data.trace.at(-1), /re-cite/);
    },
  );
