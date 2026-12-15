import test from "node:test";
import assert from "node:assert/strict";
import {youtubeProvider, hackerNewsProvider, redditProvider, buildProviders} from "./providers.mjs";
import {agentResearch} from "./agent.mjs";

// Routes fake network calls by a piece of the URL.
const fakeNetwork = (t, routes) => t.mock.method(globalThis, "fetch", async (url, options) => {
  const u = new URL(String(url));
  for (const [match, handler] of Object.entries(routes)) if (u.href.includes(match)) return handler(u, options);
  throw new Error("unexpected request to " + u.hostname);
});

const youtubeRoutes = {
  "/youtube/v3/search": u => {
    assert.equal(u.searchParams.get("key"), "yt-key");
    assert.equal(u.searchParams.get("q"), "best phone");
    return Response.json({items: [{id: {videoId: "vid1"}, snippet: {title: "Phone review"}}, {id: {}, snippet: {title: "A channel"}}]});
  },
  "/youtube/v3/commentThreads": u => {
    assert.equal(u.searchParams.get("videoId"), "vid1");
    return Response.json({items: [
      {snippet: {topLevelComment: {snippet: {textOriginal: "The OnePlus 13 battery lasts two days easily."}}}},
      {snippet: {topLevelComment: {snippet: {textOriginal: "The OnePlus 13 battery lasts two days easily."}}}}
    ]});
  }
};

test("YouTube provider returns videos and de-duplicated comments", async t => {
  fakeNetwork(t, youtubeRoutes);
  const youtube = youtubeProvider("yt-key");
  const posts = await youtube.search("best phone");
  assert.deepEqual(posts, [{id: "vid1", url: "https://www.youtube.com/watch?v=vid1", title: "Phone review", network: "youtube"}]);
  assert.deepEqual(await youtube.comments(posts[0], 12), ["The OnePlus 13 battery lasts two days easily."]);
});

test("YouTube quota and disabled-comment errors are handled clearly", async t => {
  fakeNetwork(t, {
    "/search": () => Response.json({error: {errors: [{reason: "quotaExceeded"}]}}, {status: 403}),
    "/commentThreads": () => Response.json({error: {errors: [{reason: "commentsDisabled"}]}}, {status: 403})
  });
  const youtube = youtubeProvider("yt-key");
  await assert.rejects(() => youtube.search("phone"), /daily quota/);
  assert.deepEqual(await youtube.comments({id: "vid1"}, 5), []);
});

test("Hacker News provider flattens the comment tree and strips HTML", async t => {
  fakeNetwork(t, {
    "/api/v1/search": () => Response.json({hits: [{objectID: 42, title: "Which laptop for programming?"}]}),
    "/api/v1/items/42": () => Response.json({children: [
      {text: "<p>I use a ThinkPad &amp; love it</p>", children: [{text: "Same here, the keyboard is great", children: []}]},
      {text: "Battery on the <i>X1</i> is fine", children: []}
    ]})
  });
  const hn = hackerNewsProvider();
  const posts = await hn.search("laptop programming");
  assert.equal(posts[0].url, "https://news.ycombinator.com/item?id=42");
  const comments = await hn.comments(posts[0], 12);
  assert.deepEqual(comments, ["I use a ThinkPad & love it", "Same here, the keyboard is great", "Battery on the X1 is fine"]);
});

test("Reddit provider gets a token, searches and reads top comments", async t => {
  fakeNetwork(t, {
    "/api/v1/access_token": (u, options) => {
      assert.match(options.headers.Authorization, /^Basic /);
      return Response.json({access_token: "tok", expires_in: 3600});
    },
    "/search": (u, options) => {
      assert.equal(options.headers.Authorization, "Bearer tok");
      return Response.json({data: {children: [{data: {id: "p1", title: "Best phone?", permalink: "/r/phones/comments/p1/x/", num_comments: 40}}, {data: {id: "p2", title: "Tiny", permalink: "/r/x/p2/", num_comments: 1}}]}});
    },
    "/comments/p1": () => Response.json([{}, {data: {children: [
      {kind: "t1", data: {author: "AutoModerator", body: "Rules reminder"}},
      {kind: "t1", data: {author: "sam", body: "Pixel 9a has great software support."}},
      {kind: "t1", data: {author: "x", body: "[deleted]"}}
    ]}}])
  });
  const reddit = redditProvider("id", "secret");
  const posts = await reddit.search("best phone");
  assert.equal(posts.length, 1);
  assert.deepEqual(await reddit.comments(posts[0], 12), ["Pixel 9a has great software support."]);
});

test("providers are chosen from the settings you provide", () => {
  assert.deepEqual(Object.keys(buildProviders({})), ["hackernews"]);
  assert.deepEqual(Object.keys(buildProviders({YOUTUBE_API_KEY: "k"})).sort(), ["hackernews", "youtube"]);
  assert.deepEqual(Object.keys(buildProviders({MONID_API_KEY: "test-credential"})).sort(), ["hackernews", "reddit", "youtube"]);
  assert.deepEqual(Object.keys(buildProviders({YOUTUBE_API_KEY: "k", REDDIT_CLIENT_ID: "a", REDDIT_CLIENT_SECRET: "b"})).sort(), ["hackernews", "reddit", "youtube"]);
});

test("the agent runs end to end with only a YouTube key and no Monid", async t => {
  fakeNetwork(t, youtubeRoutes);
  const call = (id, name, args) => ({id, type: "function", function: {name, arguments: JSON.stringify(args)}});
  const replies = [
    {content: "", tool_calls: [call("1", "search_discussions", {network: "youtube", query: "best phone"})]},
    {content: "", tool_calls: [call("2", "read_comments", {network: "youtube", post_id: "vid1"}), call("3", "read_comments", {network: "reddit", post_id: "x"})]},
    {content: JSON.stringify({picks: [{name: "OnePlus 13", verdict: "Great battery", evidence: [{cid: "c1", quote: "battery lasts two days easily", tone: "Support"}]}]})}
  ];
  let turn = 0;
  const request = new Request("http://localhost/research", {method: "POST", body: JSON.stringify({question: "Which phone under 50k?"})});
  const body = await (await agentResearch(request, {YOUTUBE_API_KEY: "yt-key"}, {chat: async () => replies[turn++]})).json();
  assert.equal(body.mode, "agent");
  assert.equal(body.picks[0].name, "OnePlus 13");
  assert.equal(body.picks[0].evidence[0].network, "youtube");
  assert.ok(body.trace.some(step => /read_comments failed: network must be one of: youtube, hackernews/.test(step)));
});
