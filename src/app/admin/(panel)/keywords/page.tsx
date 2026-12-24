import Link from "next/link";

import { AdminPagination, Badge, EmptyAdmin, PageHeader, Table, Td } from "@/components/admin/ui";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { KEYWORD_KIND_LABELS } from "@/lib/cms/keywords";
import { clampPage, PAGE_SIZE } from "@/lib/utils";

export const metadata = { title: "الكلمات المفتاحية" };

export default async function KeywordsAdmin({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser("articles.manage");
  const sp = await searchParams;
  const page = clampPage(sp.page);
  const [total, items] = await Promise.all([
    prisma.keyword.count(),
    prisma.keyword.findMany({ orderBy: { createdAt: "asc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  return (
    <>
      <PageHeader
        title="الكلمات المفتاحية"
        description="تتحول الكلمة تلقائياً لرابط أول مرة تظهر فيها في كل مقال."
        actions={<Link href="/admin/keywords/new" className="btn-primary">+ كلمة جديدة</Link>}
      />
      {items.length ? (
        <>
          <Table head={["الكلمة (عربي)", "الكلمة (إنجليزي)", "الوجهة", "الحالة", "الربط التلقائي"]}>
            {items.map((k) => (
              <tr key={k.id}>
                <Td><Link href={`/admin/keywords/${k.id}`} className="font-medium text-navy hover:underline">{k.termAr}</Link></Td>
                <Td className="text-xs" >{k.termEn}</Td>
                <Td className="text-xs">{KEYWORD_KIND_LABELS[k.kind]}</Td>
                <Td><Badge tone={k.enabled ? "green" : "gray"}>{k.enabled ? "مفعّلة" : "موقوفة"}</Badge></Td>
                <Td><Badge tone={k.autoLink ? "blue" : "gray"}>{k.autoLink ? "نعم" : "لا"}</Badge></Td>
              </tr>
            ))}
          </Table>
          <AdminPagination page={page} pages={Math.ceil(total / PAGE_SIZE)} total={total} hrefFor={(p) => `/admin/keywords?page=${p}`} />
        </>
      ) : (
        <EmptyAdmin text="لا توجد كلمات مفتاحية بعد." action={<Link href="/admin/keywords/new" className="btn-primary">+ كلمة جديدة</Link>} />
      )}
    </>
  );
}
