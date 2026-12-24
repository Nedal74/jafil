import Link from "next/link";
import { notFound } from "next/navigation";

import { ActionForm, Checkbox, ConfirmAction, SelectField, SubmitButton, TextArea, TextField } from "@/components/admin/forms";
import { PageHeader, Panel } from "@/components/admin/ui";
import { options } from "@/lib/admin/labels";
import { KEYWORD_KIND_LABELS } from "@/lib/cms/keywords";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { deleteKeyword, saveKeyword } from "../actions";

export const metadata = { title: "كلمة مفتاحية" };

export default async function KeywordEditor({ params }: { params: Promise<{ id: string }> }) {
  await requireUser("articles.manage");
  const { id } = await params;
  const k = id === "new" ? null : await prisma.keyword.findUnique({ where: { id } });
  if (id !== "new" && !k) notFound();
  return (
    <>
      <PageHeader
        title={k ? k.termAr : "كلمة مفتاحية جديدة"}
        actions={
          k?.kind === "TOPIC" && k.enabled && (
            <Link href={`/ar/topics/${encodeURIComponent(k.slug)}`} target="_blank" className="btn-outline px-3 py-1.5 text-xs">عرض الصفحة ↗</Link>
          )
        }
      />
      <ActionForm action={saveKeyword} className="space-y-6">
        {k && <input type="hidden" name="id" value={k.id} />}
        <Panel title="الكلمة">
          <div className="grid gap-4 md:grid-cols-2">
            <TextField name="termAr" label="الكلمة (عربي)" defaultValue={k?.termAr} required />
            <TextField name="termEn" label="الكلمة (إنجليزي)" defaultValue={k?.termEn} required dir="ltr" />
            <TextField name="variantsAr" label="صيغ أخرى (عربي)" defaultValue={k?.variantsAr.join("، ")} hint="مفصولة بفاصلة، مثل: الميراث، المواريث" />
            <TextField name="variantsEn" label="صيغ أخرى (إنجليزي)" defaultValue={k?.variantsEn.join(", ")} dir="ltr" hint="comma-separated" />
            <TextField name="titleAr" label="عنوان يظهر عند الوقوف على الرابط (عربي)" defaultValue={k?.titleAr} maxLength={70} />
            <TextField name="titleEn" label="عنوان يظهر عند الوقوف على الرابط (إنجليزي)" defaultValue={k?.titleEn} maxLength={70} dir="ltr" />
            <TextArea name="descriptionAr" label="الوصف (عربي)" defaultValue={k?.descriptionAr} rows={3} maxLength={300} />
            <TextArea name="descriptionEn" label="الوصف (إنجليزي)" defaultValue={k?.descriptionEn} rows={3} maxLength={300} dir="ltr" />
          </div>
        </Panel>
        <Panel title="وجهة الرابط">
          <div className="grid gap-4 md:grid-cols-2">
            <SelectField name="kind" label="الوجهة" defaultValue={k?.kind ?? "TOPIC"} options={options(KEYWORD_KIND_LABELS)} />
            <TextField name="pagePath" label="مسار الصفحة في الموقع" defaultValue={k?.pagePath} dir="ltr" placeholder="/projects" hint="يُستخدم عند اختيار «صفحة في الموقع»" />
            <TextField name="externalUrl" label="الرابط الخارجي" defaultValue={k?.externalUrl} dir="ltr" placeholder="https://" hint="يُستخدم عند اختيار «رابط خارجي»" />
          </div>
          <div className="mt-6 flex flex-wrap gap-6">
            <Checkbox name="enabled" label="مفعّلة" defaultChecked={k?.enabled ?? true} hint="الموقوفة لا تظهر في المقالات ولا لها صفحة" />
            <Checkbox name="autoLink" label="ربط تلقائي في المقالات" defaultChecked={k?.autoLink ?? true} />
          </div>
        </Panel>
        <div className="flex items-center justify-between">
          <SubmitButton>{k ? "حفظ" : "إنشاء"}</SubmitButton>
        </div>
      </ActionForm>
      {k && <div className="mt-6"><ConfirmAction action={deleteKeyword} label="حذف الكلمة" fields={{ id: k.id }} confirm="حذف الكلمة نهائياً؟" /></div>}
    </>
  );
}
