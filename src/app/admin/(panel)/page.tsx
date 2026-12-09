import Link from "next/link";

import { Badge, PageHeader, Panel, StatCard, Table, Td } from "@/components/admin/ui";
import { LEAD_SOURCE_LABELS, LEAD_STATUS_LABELS, LEAD_STATUS_TONE } from "@/lib/admin/labels";
import { can } from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { formatDateTime, formatNumber } from "@/lib/format";
import { leadScope } from "@/lib/leads/scope";
import { computeInventory } from "@/lib/projects/inventory";
import { visitDay, visitSources, type VisitSource } from "@/lib/visits";
import { getSetting } from "@/lib/settings";

export const metadata = { title: "نظرة عامة" };

export default async function Overview() {
  const user = await requireUser("dashboard.view");
  const since7 = new Date(Date.now() - 7 * 86_400_000);
  const since30 = new Date(Date.now() - 30 * 86_400_000);
  const seeLeads = can(user.role, "leads.view");
  const seeFin = can(user.role, "financing.view");
  const seeProjects = can(user.role, "projects.manage") || can(user.role, "units.manage");

  const seeChats = can(user.role, "assistant.conversations.view");
  const today = visitDay(new Date());
  const days = Array.from({ length: 7 }, (_, index) => new Date(today.getTime() - (6 - index) * 86_400_000));
  const scope = leadScope(user);
  const [leads7, leadsNew, leadsBySource, recentLeads, fin7, finNew, projects, inv, wa30, chats30, questionCount, questions, visits] = await Promise.all([
    seeLeads ? prisma.lead.count({ where: { AND: [scope, { createdAt: { gte: since7 } }] } }) : 0,
    seeLeads ? prisma.lead.count({ where: { AND: [scope, { status: "NEW" }] } }) : 0,
    seeLeads ? prisma.lead.groupBy({ by: ["source"], where: { AND: [scope, { createdAt: { gte: since30 } }] }, _count: true }) : [],
    seeLeads ? prisma.lead.findMany({ where: scope, orderBy: { createdAt: "desc" }, take: 6, include: { project: { select: { nameAr: true } } } }) : [],
    seeFin ? prisma.financingApplication.count({ where: { createdAt: { gte: since7 } } }) : 0,
    seeFin ? prisma.financingApplication.count({ where: { status: "NEW" } }) : 0,
    seeProjects
      ? prisma.project.findMany({
          where: { status: "PUBLISHED" },
          select: { id: true, nameAr: true, inventoryBasis: true, manualInventoryTotal: true, units: { select: { status: true } } },
          orderBy: { displayOrder: "asc" },
          take: 12,
        })
      : [],
    getSetting("inventory"),
    prisma.ctaClick.count({ where: { channel: "whatsapp", createdAt: { gte: since30 } } }),
    seeChats ? prisma.chatConversation.count({ where: { createdAt: { gte: since30 } } }) : 0,
    seeChats ? prisma.chatMessage.count({ where: { role: "user", createdAt: { gte: since30 } } }) : 0,
    seeChats ? prisma.chatMessage.findMany({
      where: { role: "user", createdAt: { gte: since30 } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 8,
      select: { id: true, content: true, createdAt: true, conversationId: true },
    }) : [],
    prisma.siteVisit.groupBy({
      by: ["day", "source"],
      where: { day: { gte: days[0], lte: today } },
      _count: true,
    }).catch((error: unknown) => {
      console.error("Could not load website visits", error);
      return null;
    }),
  ]);

  const dailyCounts = new Map<number, number>();
  const sourceCounts = new Map<VisitSource, number>();
  let totalVisits = 0;
  for (const visit of visits ?? []) {
    const day = visit.day.getTime();
    const source = visit.source as VisitSource;
    dailyCounts.set(day, (dailyCounts.get(day) ?? 0) + visit._count);
    sourceCounts.set(source, (sourceCounts.get(source) ?? 0) + visit._count);
    totalVisits += visit._count;
  }
  const peak = Math.max(1, ...dailyCounts.values());
  const dayLabel = new Intl.DateTimeFormat("ar-SA", { calendar: "gregory", day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <>
      <PageHeader title={`مرحباً ${user.name}`} description="زيارات الموقع، تفاعل الزوار، ونشاط المبيعات." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="زيارات اليوم" value={visits ? formatNumber(dailyCounts.get(today.getTime()) ?? 0, "ar") : "—"} />
        <StatCard label="زيارات آخر 7 أيام" value={visits ? formatNumber(totalVisits, "ar") : "—"} />
        {seeChats && <StatCard label="أسئلة المساعد (30 يوماً)" value={formatNumber(questionCount, "ar")} href="#assistant-questions" />}
        {seeLeads && <StatCard label="عملاء جدد (7 أيام)" value={formatNumber(leads7, "ar")} href="/admin/leads" />}
        {seeLeads && <StatCard label="بانتظار التواصل" value={formatNumber(leadsNew, "ar")} href="/admin/leads?status=NEW" />}
        {seeFin && <StatCard label="طلبات تمويل (7 أيام)" value={formatNumber(fin7, "ar")} href="/admin/financing" />}
        {seeFin && <StatCard label="طلبات تمويل جديدة" value={formatNumber(finNew, "ar")} href="/admin/financing?status=NEW" />}
        <StatCard label="نقرات واتساب (30 يوماً)" value={formatNumber(wa30, "ar")} />
        {seeChats && <StatCard label="محادثات المساعد (30 يوماً)" value={formatNumber(chats30, "ar")} href="/admin/assistant" />}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="الزيارات اليومية · آخر 7 أيام">
          {visits ? (
            <>
              <p className="mb-4 text-xs text-muted">بتوقيت الرياض. تشمل الزيارات التي وافق أصحابها على التحليلات.</p>
              <ul className="grid grid-cols-7 gap-1 sm:gap-3">
                {days.map((day) => {
                  const count = dailyCounts.get(day.getTime()) ?? 0;
                  return (
                    <li key={day.toISOString()} className="min-w-0 text-center text-xs">
                      <span className="font-semibold text-navy">{formatNumber(count, "ar")}</span>
                      <div className="mx-auto my-2 flex h-24 max-w-10 items-end rounded bg-beige-50" aria-hidden>
                        <div className="w-full rounded bg-navy" style={{ height: `${(count / peak) * 100}%` }} />
                      </div>
                      <span className="block text-muted">{dayLabel.format(day)}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : <p className="text-sm text-muted">تعذّر تحميل بيانات الزيارات.</p>}
        </Panel>
        <Panel title="مصادر زيارات الموقع · آخر 7 أيام">
          {totalVisits ? (
            <ul className="space-y-3">
              {[...sourceCounts].sort((a, b) => b[1] - a[1]).map(([source, count]) => {
                const share = count / totalVisits;
                return (
                  <li key={source} className="text-sm">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span>{visitSources[source] ?? "مصدر آخر"}</span>
                      <span className="text-muted">{formatNumber(count, "ar")} · {new Intl.NumberFormat("ar", { style: "percent" }).format(share)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-beige-50" aria-hidden>
                      <div className="h-2 rounded-full bg-sand" style={{ width: `${share * 100}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-muted">{visits ? "لا توجد زيارات مسجلة خلال هذه الفترة." : "تعذّر تحميل مصادر الزيارات."}</p>}
        </Panel>
        {seeChats && (
          <div id="assistant-questions" className="scroll-mt-6 xl:col-span-2">
            <Panel title="أحدث أسئلة المساعد العقاري" actions={<Link href="/admin/assistant" className="text-sm text-navy hover:underline">عرض المحادثات</Link>}>
              {questions.length ? (
                <ul className="divide-y divide-line">
                  {questions.map((question) => (
                    <li key={question.id} className="py-3">
                      <p dir="auto" className="whitespace-pre-wrap break-words text-start text-sm leading-7 text-ink">{question.content}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
                        <time dateTime={question.createdAt.toISOString()}>{formatDateTime(question.createdAt)}</time>
                        <Link href={`/admin/assistant/conversations/${question.conversationId}`} className="text-navy hover:underline">عرض المحادثة</Link>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">لا توجد أسئلة مسجلة خلال آخر 30 يوماً.</p>}
            </Panel>
          </div>
        )}
        {seeLeads && (
          <Panel title="أحدث العملاء" actions={<Link href="/admin/leads" className="text-sm text-navy">عرض الكل</Link>}>
            {recentLeads.length ? (
              <ul className="divide-y divide-line">
                {recentLeads.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span><Link href={`/admin/leads/${l.id}`} className="font-medium text-navy hover:underline">{l.name}</Link><span className="block text-xs text-muted">{LEAD_SOURCE_LABELS[l.source]}{l.project ? ` · ${l.project.nameAr}` : ""} · {formatDateTime(l.createdAt)}</span></span>
                    <Badge tone={LEAD_STATUS_TONE[l.status]}>{LEAD_STATUS_LABELS[l.status]}</Badge>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">لا يوجد عملاء بعد.</p>}
          </Panel>
        )}
        {seeLeads && (
          <Panel title="مصادر العملاء (30 يوماً)">
            {leadsBySource.length ? (
              <ul className="space-y-2">
                {leadsBySource.sort((a, b) => b._count - a._count).map((s) => {
                  const max = Math.max(...leadsBySource.map((x) => x._count));
                  return (
                    <li key={s.source} className="text-sm">
                      <div className="flex justify-between"><span>{LEAD_SOURCE_LABELS[s.source]}</span><span className="font-medium">{s._count}</span></div>
                      <div className="mt-1 h-2 rounded-full bg-beige-50"><div className="h-2 rounded-full bg-sand" style={{ width: `${(s._count / max) * 100}%` }} /></div>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-sm text-muted">لا توجد بيانات.</p>}
          </Panel>
        )}
        {seeProjects && (
          <Panel title="مبيعات المشاريع المنشورة" className="xl:col-span-2">
            <Table head={["المشروع", "متاح", "محجوز", "مباع", "المقام", "نسبة المبيعات"]} empty={projects.length ? false : "لا توجد مشاريع منشورة"}>
              {projects.map((p) => {
                const s = computeInventory(p.units, p.inventoryBasis, p.manualInventoryTotal, inv.countReservedAsSold);
                return (
                  <tr key={p.id}>
                    <Td><Link href={`/admin/projects/${p.id}`} className="text-navy hover:underline">{p.nameAr}</Link></Td>
                    <Td>{s.available}</Td><Td>{s.reserved}</Td><Td>{s.sold}</Td><Td>{s.denominator}</Td>
                    <Td>
                      {s.soldPercent == null ? <span className="text-muted">لا يوجد مخزون</span> : (
                        <div className="flex items-center gap-2"><div className="h-2 w-24 rounded-full bg-beige-50"><div className="h-2 rounded-full bg-navy" style={{ width: `${Math.min(100, s.soldPercent)}%` }} /></div>{s.soldPercent}%</div>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </Table>
          </Panel>
        )}
      </div>
    </>
  );
}
