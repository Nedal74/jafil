export const visitSources = {
  direct: "زيارة مباشرة",
  search: "محركات البحث",
  social: "وسائل التواصل الاجتماعي",
  paid: "إعلانات مدفوعة",
  email: "البريد الإلكتروني",
  referral: "إحالات من مواقع أخرى",
  campaign: "حملات أخرى",
} as const;

export type VisitSource = keyof typeof visitSources;

export function visitSource(url: URL, referrer: string): VisitSource {
  const medium = url.searchParams.get("utm_medium")?.trim().toLowerCase() ?? "";
  const source = url.searchParams.get("utm_source")?.trim().toLowerCase() ?? "";
  if (/^(cpc|ppc|cpm|cpv|paid(?:[\s_-].*)?|display)$/.test(medium) ||
      ["gclid", "gbraid", "wbraid", "msclkid"].some((key) => url.searchParams.has(key))) return "paid";
  if (/^(email|e-mail|newsletter)$/.test(medium)) return "email";
  if (/^(social|social[-_ ]media)$/.test(medium) ||
      /^(facebook|instagram|tiktok|snapchat|linkedin|twitter|whatsapp|x|fb|ig)$/.test(source)) return "social";
  if (/^(organic|organic[-_ ]search)$/.test(medium)) return "search";
  if (source || medium || url.searchParams.has("utm_campaign")) return "campaign";

  try {
    const ref = new URL(referrer);
    if (ref.origin === url.origin || !/^https?:$/.test(ref.protocol)) return "direct";
    if (/(^|\.)(google\.(?:com(?:\.[a-z]{2})?|co\.[a-z]{2}|[a-z]{2})|bing\.com|yahoo\.com|duckduckgo\.com|yandex\.(?:com|ru))$/.test(ref.hostname)) return "search";
    if (/(^|\.)(facebook\.com|instagram\.com|tiktok\.com|snapchat\.com|linkedin\.com|twitter\.com|x\.com|t\.co|whatsapp\.com|youtube\.com)$/.test(ref.hostname)) return "social";
    return "referral";
  } catch {
    return "direct";
  }
}

const riyadhDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" });

export function visitDay(date: Date) {
  const parts = riyadhDate.formatToParts(date);
  const part = (type: "year" | "month" | "day") => Number(parts.find((entry) => entry.type === type)?.value);
  return new Date(Date.UTC(part("year"), part("month") - 1, part("day")));
}
