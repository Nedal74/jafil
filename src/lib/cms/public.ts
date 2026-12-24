import "server-only";

import { cache } from "react";

import { prisma } from "@/lib/db";
import { pick, type Locale } from "@/lib/i18n/config";
import { findKeywordHits, type KeywordRule } from "./markdown";

const PUBLISHED = { status: "PUBLISHED" as const, publishedAt: { lte: new Date() } };

/** Text of one article in one language, used for keyword matching. */
function textOf(a: { titleAr: string; titleEn: string; bodyAr: string | null; bodyEn: string | null }, locale: Locale) {
  return [pick(a, "title", locale), pick(a, "body", locale)].join("\n");
}

/** Up to `take` other published articles that share the most keywords with this one, then the newest. */
export async function getRelatedArticles(opts: { id: string; locale: Locale; body: string; rules: KeywordRule[]; take?: number }) {
  const take = opts.take ?? 3;
  const mine = opts.rules.filter((r) => findKeywordHits(opts.body, r.terms).length > 0);
  const candidates = await prisma.article.findMany({
    where: { ...PUBLISHED, id: { not: opts.id } },
    orderBy: { publishedAt: "desc" },
    take: 60,
    include: { coverImage: true },
  });

  const scored = candidates
    .map((a) => {
      const text = textOf(a, opts.locale);
      const score = mine.filter((r) => findKeywordHits(text, r.terms).length > 0).length;
      return { a, score };
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score);

  if (scored.length) return scored.slice(0, take).map((x) => x.a);
  return candidates.slice(0, take);
}

export const getTopicKeyword = cache((slug: string) => prisma.keyword.findFirst({ where: { slug, enabled: true, kind: "TOPIC" } }));

/** Published articles whose title or body mentions any of the terms (spelling variants ignored). */
export async function getArticlesForTerms(terms: string[], locale: Locale) {
  if (terms.length === 0) return [];
  const rows = await prisma.article.findMany({
    where: PUBLISHED,
    orderBy: { publishedAt: "desc" },
    take: 500,
    include: { coverImage: true },
  });
  return rows.filter((a) => findKeywordHits(textOf(a, locale), terms).length > 0);
}
