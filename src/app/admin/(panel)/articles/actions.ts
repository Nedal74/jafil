"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { fail, fdObject, guarded, ok, zf } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { can } from "@/lib/auth/permissions";
import { checkLinks, normalizeLinks } from "@/lib/cms/links";
import { getValidInternalPaths, siteHosts } from "@/lib/cms/targets";
import { prisma } from "@/lib/db";
import { recordSlugRedirects } from "@/lib/redirects";
import { slugify } from "@/lib/utils";

const schema = z.object({
  titleAr: zf.required(200),
  titleEn: zf.required(200),
  slugAr: zf.slug(),
  slugEn: zf.slug(),
  excerptAr: zf.optText(500),
  excerptEn: zf.optText(500),
  bodyAr: zf.optText(50000),
  bodyEn: zf.optText(50000),
  coverImageId: zf.optText(40),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
  publishedAt: z.preprocess((v) => (v ? new Date(String(v)) : null), z.date({ error: "تاريخ غير صالح" }).nullable()),
  seoTitleAr: zf.optText(70),
  seoTitleEn: zf.optText(70),
  seoDescriptionAr: zf.optText(170),
  seoDescriptionEn: zf.optText(170),
  autoLinkDisabled: zf.bool(),
});

export const saveArticle = guarded("articles.manage", async (user, _prev: unknown, fd: FormData) => {
  const id = (fd.get("id") as string) || null;
  const raw = fdObject(fd);
  if (!raw.slugAr?.trim() && raw.titleAr) raw.slugAr = slugify(raw.titleAr);
  if (!raw.slugEn?.trim() && raw.titleEn) raw.slugEn = slugify(raw.titleEn);
  const parsed = schema.parse(raw);
  // Links: absolute links to this site become relative, then every internal link must point to a live page.
  const hosts = siteHosts();
  const d = {
    ...parsed,
    bodyAr: normalizeLinks(parsed.bodyAr ?? "", hosts),
    bodyEn: normalizeLinks(parsed.bodyEn ?? "", hosts),
  };
  if (d.status === "PUBLISHED") {
    const valid = await getValidInternalPaths();
    const issues = [
      ...checkLinks(d.bodyAr, valid, hosts).map((i) => ({ ...i, lang: "عربي" })),
      ...checkLinks(d.bodyEn, valid, hosts).map((i) => ({ ...i, lang: "English" })),
    ];
    if (issues.length) {
      const first = issues.slice(0, 5).map((i) => `• ${i.lang} سطر ${i.line}: ${i.reason} (${i.text})`).join("\n");
      return fail(`لا يمكن النشر قبل إصلاح الروابط:\n${first}${issues.length > 5 ? `\n… و${issues.length - 5} أخرى` : ""}`);
    }
  }
  const publishedAt = d.status === "PUBLISHED" ? d.publishedAt ?? new Date() : d.publishedAt;
  const existing = id ? await prisma.article.findUnique({ where: { id } }) : null;
  if (id && !existing) return fail("المقال غير موجود");

  // Legal sign-off: only reviewers can set the mark; everyone else keeps the stored value.
  const legalReviewed = can(user.role, "articles.review") ? fd.get("legalReviewed") === "on" : (existing?.legalReviewed ?? false);
  if (d.status === "PUBLISHED" && !legalReviewed) {
    return fail("لا يمكن نشر المقال قبل اعتماد المراجعة القانونية (يلزم صلاحية المراجعة)");
  }

  if (existing) {
    await prisma.article.update({ where: { id: existing.id }, data: { ...d, legalReviewed, publishedAt } });
    if (existing.status === "PUBLISHED") await recordSlugRedirects(existing, d, "news");
    await audit({ userId: user.id, action: "update", entity: "article", entityId: existing.id, summary: d.titleAr });
    revalidatePath("/", "layout");
    return ok();
  }
  const a = await prisma.article.create({ data: { ...d, legalReviewed, publishedAt } });
  await audit({ userId: user.id, action: "create", entity: "article", entityId: a.id, summary: d.titleAr });
  revalidatePath("/", "layout");
  redirect(`/admin/articles/${a.id}`);
});

export const deleteArticle = guarded("articles.manage", async (user, fd: FormData) => {
  const id = z.string().parse(fd.get("id"));
  const a = await prisma.article.delete({ where: { id } });
  await audit({ userId: user.id, action: "delete", entity: "article", entityId: id, summary: a.titleAr });
  revalidatePath("/", "layout");
  redirect("/admin/articles");
});
