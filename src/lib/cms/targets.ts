import "server-only";

import { prisma } from "@/lib/db";

/** An internal page an editor can link to. Hrefs are per language; labels are shown in the editor. */
export type LinkTarget = {
  group: "articles" | "projects" | "pages";
  labelAr: string;
  labelEn: string;
  hrefAr: string;
  hrefEn: string;
};

export const SITE_PAGES: { path: string; labelAr: string; labelEn: string }[] = [
  { path: "/projects", labelAr: "المشاريع العقارية", labelEn: "Real estate projects" },
  { path: "/financing", labelAr: "خدمات التمويل", labelEn: "Financing services" },
  { path: "/about", labelAr: "من نحن", labelEn: "About us" },
  { path: "/news", labelAr: "الأخبار والمقالات", labelEn: "News and articles" },
  { path: "/contact", labelAr: "تواصل معنا", labelEn: "Contact us" },
];

/** Targets for the article editor's internal-link picker: published items only, so links never break. */
export async function getLinkTargets(): Promise<LinkTarget[]> {
  const [articles, projects] = await Promise.all([
    prisma.article.findMany({ where: { status: "PUBLISHED" }, select: { titleAr: true, titleEn: true, slugAr: true, slugEn: true }, orderBy: { updatedAt: "desc" }, take: 500 }),
    prisma.project.findMany({ where: { status: "PUBLISHED" }, select: { nameAr: true, nameEn: true, slugAr: true, slugEn: true }, orderBy: { updatedAt: "desc" }, take: 500 }),
  ]);
  return [
    ...articles.map((a) => ({
      group: "articles" as const,
      labelAr: a.titleAr,
      labelEn: a.titleEn,
      hrefAr: `/ar/news/${encodeURIComponent(a.slugAr)}`,
      hrefEn: `/en/news/${encodeURIComponent(a.slugEn)}`,
    })),
    ...projects.map((p) => ({
      group: "projects" as const,
      labelAr: p.nameAr,
      labelEn: p.nameEn,
      hrefAr: `/ar/projects/${encodeURIComponent(p.slugAr)}`,
      hrefEn: `/en/projects/${encodeURIComponent(p.slugEn)}`,
    })),
    ...SITE_PAGES.map((s) => ({ group: "pages" as const, labelAr: s.labelAr, labelEn: s.labelEn, hrefAr: `/ar${s.path}`, hrefEn: `/en${s.path}` })),
  ];
}

/** Every internal path that exists on the live site right now (published items, site pages, topic pages, homepages). */
export async function getValidInternalPaths(): Promise<string[]> {
  const [targets, topics] = await Promise.all([
    getLinkTargets(),
    prisma.keyword.findMany({ where: { enabled: true, kind: "TOPIC" }, select: { slug: true } }),
  ]);
  return [
    "/ar",
    "/en",
    ...targets.flatMap((t) => [t.hrefAr, t.hrefEn]),
    ...topics.flatMap((k) => [`/ar/topics/${encodeURIComponent(k.slug)}`, `/en/topics/${encodeURIComponent(k.slug)}`]),
  ];
}

/** Hostnames that count as "this site" for link normalisation. */
export function siteHosts(): string[] {
  try {
    const h = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://aljafil.com").hostname;
    return [h];
  } catch {
    return ["aljafil.com"];
  }
}
