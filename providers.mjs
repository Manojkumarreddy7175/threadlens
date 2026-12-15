// Data sources for the agent. Each provider has the same two methods:
//   search(query)            -> [{id, url, title, network}]
//   comments(post, limit)    -> [comment text, ...]
// YouTube (official API) and Hacker News need no Monid. Reddit uses its official API when you
// have approved credentials, otherwise Monid. Monid is only a fallback now.
import {endpoint, discussions, objects} from "./research.mjs";

export const LABELS = {reddit: "Reddit", youtube: "YouTube", hackernews: "Hacker News"};

const unique = (texts, limit) => [...new Set(texts.map(t => String(t ?? "").trim().slice(0, 1400)).filter(Boolean))].slice(0, limit);

const htmlToText = html => String(html ?? "")
  .replace(/<p>/g, "\n").replace(/<[^>]+>/g, "")
  .replace(/&#x27;/g, "'").replace(/&#x2F;/g, "/").replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&")
  .trim();

async function getJson(url, options = {}, who = "data source") {
  let response;
  try { response = await fetch(url, {...options, signal: AbortSignal.timeout(20000)}); }
  catch (error) {
    throw new Error(error?.name === "TimeoutError" ? "The " + who + " did not answer within 20 seconds." : "Could not reach the " + who + ".");
  }
  if (!response.ok) {
    let reason = "";
    try { reason = (await response.json())?.error?.errors?.[0]?.reason || ""; } catch { /* body is optional */ }
    throw Object.assign(new Error(reason === "quotaExceeded" ? "The " + who + " daily quota is used up." : "The " + who + " returned HTTP " + response.status + "."), {status: response.status, reason});
  }
  return response.json();
}

// ---------------------------------------------------------------- YouTube (official API, free key)
export function youtubeProvider(apiKey, regionCode) {
  const get = (path, params) => {
    const url = new URL("https://www.googleapis.com/youtube/v3/" + path);
    for (const [key, value] of Object.entries({...params, key: apiKey})) url.searchParams.set(key, value);
    return getJson(url, {}, "YouTube API");
  };
  return {
    async search(query) {
      const data = await get("search", {part: "snippet", type: "video", maxResults: "3", order: "relevance", ...(regionCode ? {regionCode} : {}), q: query});
      return (data.items || []).filter(item => item.id?.videoId).map(item => ({
        id: item.id.videoId, url: "https://www.youtube.com/watch?v=" + item.id.videoId,
        title: item.snippet?.title || "YouTube video", network: "youtube"
      }));
    },
    async comments(post, limit) {
      try {
        const data = await get("commentThreads", {part: "snippet", videoId: post.id, maxResults: String(Math.min(100, Math.max(limit, 1))), order: "relevance", textFormat: "plainText"});
        return unique((data.items || []).map(item => item.snippet?.topLevelComment?.snippet?.textOriginal), limit);
      } catch (error) {
        if (error.reason === "commentsDisabled") return [];
        throw error;
      }
    }
  };
}

// ---------------------------------------------------------------- Hacker News (free, no key)
export function hackerNewsProvider() {
  return {
    async search(query) {
      const url = new URL("https://hn.algolia.com/api/v1/search");
      url.search = new URLSearchParams({query, tags: "story", hitsPerPage: "3", numericFilters: "num_comments>4"}).toString();
      const data = await getJson(url, {}, "Hacker News API");
      return (data.hits || []).map(hit => ({
        id: String(hit.objectID), url: "https://news.ycombinator.com/item?id=" + hit.objectID,
        title: hit.title || "Hacker News story", network: "hackernews"
      }));
    },
    async comments(post, limit) {
      const data = await getJson("https://hn.algolia.com/api/v1/items/" + encodeURIComponent(post.id), {}, "Hacker News API");
      const texts = [];
      const walk = nodes => { for (const node of nodes || []) { if (node.text) texts.push(htmlToText(node.text)); if (texts.length >= limit * 2) return; walk(node.children); } };
      walk(data.children);
      return unique(texts, limit);
    }
  };
}

// ---------------------------------------------------------------- Reddit (official API, needs approved credentials)
export function redditProvider(clientId, secret, userAgent = "threadlens/1.0 (student project)") {
  let token = null, expires = 0;
  const bearer = async () => {
    if (token && Date.now() < expires) return token;
    const data = await getJson("https://www.reddit.com/api/v1/access_token", {
      method: "POST",
      headers: {Authorization: "Basic " + Buffer.from(clientId + ":" + secret).toString("base64"), "User-Agent": userAgent, "Content-Type": "application/x-www-form-urlencoded"},
      body: "grant_type=client_credentials"
    }, "Reddit API");
    if (!data.access_token) throw new Error("Reddit did not return an access token. Check your credentials.");
    token = data.access_token; expires = Date.now() + Math.max(60, (data.expires_in || 3600) - 60) * 1000;
    return token;
  };
  const get = async (path, params) => {
    const url = new URL("https://oauth.reddit.com" + path);
    for (const [key, value] of Object.entries({...params, raw_json: "1"})) url.searchParams.set(key, value);
    return getJson(url, {headers: {Authorization: "Bearer " + await bearer(), "User-Agent": userAgent}}, "Reddit API");
  };
  return {
    async search(query) {
      const data = await get("/search", {q: query, limit: "5", sort: "relevance", type: "link"});
      return (data.data?.children || []).map(child => child.data).filter(post => post?.id && post.num_comments >= 5).slice(0, 3).map(post => ({
        id: post.id, url: "https://www.reddit.com" + post.permalink, title: post.title || "Reddit thread", network: "reddit"
      }));
    },
    async comments(post, limit) {
      const data = await get("/comments/" + encodeURIComponent(post.id), {limit: String(limit * 2), depth: "1", sort: "top"});
      const children = data?.[1]?.data?.children || [];
      return unique(children.filter(c => c.kind === "t1" && c.data?.author !== "AutoModerator" && !/^\[(deleted|removed)\]$/.test(c.data?.body)).map(c => c.data.body), limit);
    }
  };
}

// ---------------------------------------------------------------- Monid (slow free endpoints, optional fallback)
const commentTexts = (items, limit) => unique(items.filter(x => typeof x.text === "string" && (x.id || x.author || x.postedAt)).map(x => x.text), limit);

export function monidProvider(network, token, connect = endpoint) {
  const handles = new Map();
  const handle = action => { if (!handles.has(action)) handles.set(action, connect(network, action, token)); return handles.get(action); };
  return {
    async search(query) { return discussions(network, await (await handle("search"))({query})); },
    async comments(post, limit) { return commentTexts(objects(await (await handle("comments"))(post)), limit); }
  };
}

// ---------------------------------------------------------------- choose providers from settings
export function buildProviders(env, deps = {}) {
  const monidToken = /^\S{6,512}$/.test(env.MONID_API_KEY || "") ? "Bearer " + env.MONID_API_KEY : null;
  const providers = {};
  if (env.YOUTUBE_API_KEY) providers.youtube = youtubeProvider(env.YOUTUBE_API_KEY, env.YOUTUBE_REGION_CODE);
  else if (monidToken) providers.youtube = monidProvider("youtube", monidToken, deps.endpoint);
  if (env.REDDIT_CLIENT_ID && env.REDDIT_CLIENT_SECRET) providers.reddit = redditProvider(env.REDDIT_CLIENT_ID, env.REDDIT_CLIENT_SECRET, env.REDDIT_USER_AGENT || undefined);
  else if (monidToken) providers.reddit = monidProvider("reddit", monidToken, deps.endpoint);
  providers.hackernews = hackerNewsProvider();
  return providers;
}
