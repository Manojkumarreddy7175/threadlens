// Minimal client for any OpenAI-compatible chat API (Ollama, Groq, Gemini, OpenRouter, ...).
// Configure with LLM_BASE_URL, LLM_MODEL and (for hosted providers) LLM_API_KEY.

export const llmConfigured = env => Boolean(env.LLM_BASE_URL?.trim() && env.LLM_MODEL?.trim());

export function explainFetchError(error, who, timeoutMs) {
  if (error?.name === "TimeoutError" || error?.name === "AbortError") return "The " + who + " did not answer within " + Math.round(timeoutMs / 1000) + " seconds.";
  const code = error?.cause?.code || error?.code;
  return "Could not reach the " + who + (code ? " (" + code + ")" : "") + ".";
}

export const secondsToMs = (value, fallbackMs) => {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : fallbackMs;
};

export async function chat({messages, tools}, env, timeoutMs = secondsToMs(env.LLM_TIMEOUT_SECONDS, 120000)) {
  const base = env.LLM_BASE_URL.trim().replace(/\/+$/, "");
  const headers = {"Content-Type": "application/json"};
  if (env.LLM_API_KEY?.trim()) headers.Authorization = "Bearer " + env.LLM_API_KEY.trim();
  const body = {model: env.LLM_MODEL.trim(), messages, tools, tool_choice: "auto", temperature: 0.2};
  if (env.LLM_REASONING_EFFORT?.trim()) body.reasoning_effort = env.LLM_REASONING_EFFORT.trim();

  const started = Date.now();
  let response;
  for (let attempt = 0; ; attempt++) {
    try {
      response = await fetch(base + "/chat/completions", {
        method: "POST", headers, body: JSON.stringify(body),
        signal: AbortSignal.timeout(Math.max(1000, timeoutMs - (Date.now() - started)))
      });
    } catch (error) { throw new Error(explainFetchError(error, "AI provider", timeoutMs)); }
    // Free tiers limit tokens per minute: wait as the provider asks, then try again (at most twice).
    if (response.status === 429 && attempt < 2) {
      const wait = Math.min(Math.max(Number(response.headers.get("retry-after")) || 8, 1), 25) * 1000;
      if (Date.now() - started + wait < timeoutMs) { await new Promise(resolve => setTimeout(resolve, wait)); continue; }
    }
    break;
  }
  if (!response.ok) {
    const reason = response.status === 429 ? "The AI provider's rate limit was reached." : "The AI provider returned HTTP " + response.status + ".";
    throw Object.assign(new Error(reason), {status: response.status});
  }
  const data = await response.json();
  const message = data.choices?.[0]?.message;
  if (!message) throw new Error("The AI provider returned an empty response.");
  return {...message, usage: data.usage};
}
