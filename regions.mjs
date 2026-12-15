export const markets = {
  IN: "India",
  AU: "Australia",
  BR: "Brazil",
  CA: "Canada",
  FR: "France",
  DE: "Germany",
  ID: "Indonesia",
  IT: "Italy",
  JP: "Japan",
  MY: "Malaysia",
  MX: "Mexico",
  NL: "Netherlands",
  NZ: "New Zealand",
  PK: "Pakistan",
  PH: "Philippines",
  SG: "Singapore",
  ZA: "South Africa",
  KR: "South Korea",
  ES: "Spain",
  AE: "United Arab Emirates",
  GB: "United Kingdom",
  US: "United States",
};
export function marketCode(input) {
  const code = typeof input === "string" ? input.trim().toUpperCase() : "";
  return Object.hasOwn(markets, code) ? code : null;
}
export function regionKey(question, region) {
  return region ? "market-" + region + "-" + question : question;
}
export function localQuery(query, region) {
  const country = markets[region];
  if (!country || query.toLowerCase().includes(country.toLowerCase()))
    return query;
  return query + " " + country;
}
