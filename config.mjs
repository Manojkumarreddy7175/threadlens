// Every setting the server, scripts and agent read from the environment.
export const ENV_NAMES = [
  "MONID_API_KEY", "MONID_TIMEOUT_SECONDS", "YOUTUBE_API_KEY", "YOUTUBE_REGION_CODE", "REDDIT_CLIENT_ID", "REDDIT_CLIENT_SECRET", "REDDIT_USER_AGENT",
  "LLM_BASE_URL", "LLM_API_KEY", "LLM_MODEL", "LLM_PRICE_IN", "LLM_PRICE_OUT",
  "LLM_TIMEOUT_SECONDS", "LLM_TIME_LIMIT_SECONDS", "LLM_MAX_COMMENTS", "LLM_REASONING_EFFORT"
];

export const pickEnv = source => Object.fromEntries(ENV_NAMES.map(name => [name, source[name]?.toString().trim() || undefined]));
