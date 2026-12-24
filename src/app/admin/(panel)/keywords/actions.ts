"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { fail, fdObject, guarded, ok, zf } from "@/lib/admin/action";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { slugify } from "@/lib/utils";

const splitList = (s: string | null | undefined) =>
  (s ?? "")
    .split(/[,،\n]/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 30);

const schema = z.object({
  termAr: zf.required(120),
  termEn: zf.required(120),
  variantsAr: zf.optText(1000),
  variantsEn: zf.optText(1000),
  titleAr: zf.optText(70),
  titleEn: zf.optText(70),
  descriptionAr: zf.optText(300),
  descriptionEn: zf.optText(300),
  kind: z.enum(["TOPIC", "SITE_PAGE", "EXTERNAL"]),
  pagePath: zf.optText(200),
  externalUrl: zf.optText(500),
  enabled: zf.bool(),
  autoLink: zf.bool(),
});

export const saveKeyword = guarded("articles.manage", async (user, _prev: unknown, fd: FormData) => {
  const id = (fd.get("id") as string) || null;
  const d = schema.parse(fdObject(fd));

  const fieldErrors: Record<string, string> = {};
  if (d.kind === "SITE_PAGE" && !(d.pagePath && d.pagePath.startsWith("/") && !d.pagePath.startsWith("//"))) {
    fieldErrors.pagePath = "أدخل مساراً يبدأ بـ / مثل /projects";
  }
  if (d.kind === "EXTERNAL" && !(d.externalUrl && /^https?:\/\//i.test(d.externalUrl))) {
    fieldErrors.externalUrl = "يجب أن يبدأ الرابط بـ https://";
  }
  if (Object.keys(fieldErrors).length) return fail("يرجى تصحيح الحقول المظللة", fieldErrors);

  const data = {
    termAr: d.termAr,
    termEn: d.termEn,
    variantsAr: splitList(d.variantsAr),
    variantsEn: splitList(d.variantsEn),
    titleAr: d.titleAr,
    titleEn: d.titleEn,
    descriptionAr: d.descriptionAr,
    descriptionEn: d.descriptionEn,
    kind: d.kind,
    pagePath: d.kind === "SITE_PAGE" ? d.pagePath : null,
    externalUrl: d.kind === "EXTERNAL" ? d.externalUrl : null,
    enabled: d.enabled,
    autoLink: d.autoLink,
  };

  if (id) {
    // The slug is the public URL of the topic page; it stays fixed once created.
    const k = await prisma.keyword.update({ where: { id }, data });
    await audit({ userId: user.id, action: "update", entity: "keyword", entityId: id, summary: k.termAr });
    revalidatePath("/", "layout");
    return ok();
  }
  const slug = slugify(d.termEn) || slugify(d.termAr);
  const k = await prisma.keyword.create({ data: { ...data, slug } });
  await audit({ userId: user.id, action: "create", entity: "keyword", entityId: k.id, summary: k.termAr });
  revalidatePath("/", "layout");
  redirect(`/admin/keywords/${k.id}`);
});

export const deleteKeyword = guarded("articles.manage", async (user, fd: FormData) => {
  const id = z.string().parse(fd.get("id"));
  const k = await prisma.keyword.delete({ where: { id } });
  await audit({ userId: user.id, action: "delete", entity: "keyword", entityId: id, summary: k.termAr });
  revalidatePath("/", "layout");
  redirect("/admin/keywords");
});
