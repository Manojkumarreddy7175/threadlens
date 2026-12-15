export const example = [
  "I need a backpack with a padded laptop sleeve for my commute.",
  "How do I measure my laptop to check if it fits?",
];
const rules = [
  [
    /laptop.*(?:sleeve|backpack)|(?:sleeve|backpack).*laptop/i,
    "Compare laptop backpacks by internal sleeve dimensions",
  ],
  [
    /noise.cancel|noisy.*(?:train|office)|block.*noise/i,
    "Compare noise-isolating headphones for this setting",
  ],
  [
    /batter(y|ies).*?(dead|last|drain)|power bank/i,
    "Compare portable chargers by capacity and output",
  ],
  [
    /measure.*laptop|laptop.*fit/i,
    "Provide a laptop measuring guide with a fit checklist",
  ],
];
export function findings(lines) {
  const groups = new Map();
  for (const quote of new Set(lines.map((s) => s.trim()).filter(Boolean))) {
    const question =
      /^(?:how|why|where|when|what|can|does|is|which)\b|\?/i.test(quote);
    const need = quote.match(
      /\b(?:I (?:really )?(?:need|want|wish I had)|looking for|recommend(?:ations for)?|suggest)\s+(.+?)[.!?]*$/i,
    );
    const matched = rules.find(([re]) => re.test(quote));
    if (!question && !need && !matched) continue;
    const title =
      matched?.[1] ||
      (need
        ? "Explore " + need[1].slice(0, 160)
        : "Answer “" + quote.slice(0, 150) + "”");
    const key = title.toLowerCase();
    if (!groups.has(key))
      groups.set(key, {
        title,
        type: question ? "Information need" : "Product suggestion",
        quotes: [],
      });
    groups.get(key).quotes.push(quote);
  }
  return [...groups.values()].sort((a, b) => b.quotes.length - a.quotes.length);
}
