import "server-only";

import { cache } from "react";
import type { Keyword } from "@prisma/client";

import { prisma } from "@/lib/db";
import type { Locale } from "@/lib/i18n/config";
import type { KeywordRule } from "./markdown";

export const KEYWORD_KIND_LABELS: Record<Keyword["kind"], string> = {
  TOPIC: "صفحة خاصة بالكلمة",
  SITE_PAGE: "صفحة في الموقع",
  EXTERNAL: "رابط خارجي",
};

/** Turns a keyword into a rule for one language, or null when it cannot link there. */
export function keywordRule(k: Keyword, locale: Locale): KeywordRule | null {
  const terms = [locale === "ar" ? k.termAr : k.termEn, ...(locale === "ar" ? k.variantsAr : k.variantsEn)]
    .map((t) => t.trim())
    .filter(Boolean);
  if (terms.length === 0) return null;
  const title = (locale === "ar" ? k.titleAr : k.titleEn) || (locale === "ar" ? k.descriptionAr : k.descriptionEn) || null;

  if (k.kind === "TOPIC") return { terms, href: `/${locale}/topics/${encodeURIComponent(k.slug)}`, title };
  if (k.kind === "SITE_PAGE" && k.pagePath) return { terms, href: `/${locale}${k.pagePath}`, title };
  if (k.kind === "EXTERNAL" && k.externalUrl && /^https?:\/\//i.test(k.externalUrl)) {
    return { terms, href: k.externalUrl, title, external: true };
  }
  return null;
}

/** Keywords eligible for auto-linking, as rules for the given language. */
export const getKeywordRules = cache(async (locale: Locale): Promise<KeywordRule[]> => {
  const list = await prisma.keyword.findMany({ where: { enabled: true, autoLink: true }, orderBy: { createdAt: "asc" } });
  return list.map((k) => keywordRule(k, locale)).filter((r): r is KeywordRule => r !== null);
});
