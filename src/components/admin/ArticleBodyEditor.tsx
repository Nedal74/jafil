"use client";

import { useMemo, useRef, useState } from "react";

import { findKeywordHits, renderMarkdown, readingMinutes, type KeywordRule } from "@/lib/cms/markdown";
import { checkLinks, normalizeLinks } from "@/lib/cms/links";
import { pastedHtmlToMarkdown } from "@/lib/cms/paste";
import type { LinkTarget } from "@/lib/cms/targets";
import { cn } from "@/lib/utils";

type Props = {
  nameAr: string;
  nameEn: string;
  defaultAr: string;
  defaultEn: string;
  targets: LinkTarget[];
  rulesAr: KeywordRule[];
  rulesEn: KeywordRule[];
  validPaths: string[];
  siteHosts: string[];
};

/** Bilingual body editor: one tab per language, both submitted with the form. */
export function ArticleBodyEditor(p: Props) {
  const [lang, setLang] = useState<"ar" | "en">("ar");
  return (
    <div>
      <div role="tablist" className="mb-4 inline-flex gap-1 rounded-lg border border-black/10 p-1">
        {(["ar", "en"] as const).map((l) => (
          <button
            key={l}
            type="button"
            role="tab"
            aria-selected={lang === l}
            onClick={() => setLang(l)}
            className={cn("rounded-md px-4 py-1.5 text-sm", lang === l ? "bg-navy text-white" : "text-muted hover:text-navy")}
          >
            {l === "ar" ? "العربية" : "English"}
          </button>
        ))}
      </div>
      <LangEditor name={p.nameAr} defaultValue={p.defaultAr} locale="ar" targets={p.targets} rules={p.rulesAr} validPaths={p.validPaths} siteHosts={p.siteHosts} hidden={lang !== "ar"} />
      <LangEditor name={p.nameEn} defaultValue={p.defaultEn} locale="en" targets={p.targets} rules={p.rulesEn} validPaths={p.validPaths} siteHosts={p.siteHosts} hidden={lang !== "en"} />
    </div>
  );
}

type Mode = "write" | "split" | "preview";

function LangEditor({
  name,
  defaultValue,
  locale,
  targets,
  rules,
  validPaths,
  siteHosts,
  hidden,
}: {
  name: string;
  defaultValue: string;
  locale: "ar" | "en";
  targets: LinkTarget[];
  rules: KeywordRule[];
  validPaths: string[];
  siteHosts: string[];
  hidden: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [mode, setMode] = useState<Mode>("split");
  const dir = locale === "ar" ? "rtl" : "ltr";

  // Preview uses the same normalisation as the server, so what you see is what gets published.
  const normalized = useMemo(() => normalizeLinks(value, siteHosts), [value, siteHosts]);
  const parsed = useMemo(() => renderMarkdown(normalized, { keywords: rules }), [normalized, rules]);
  const linkIssues = useMemo(() => checkLinks(value, validPaths, siteHosts), [value, validPaths, siteHosts]);
  const found = useMemo(() => rules.filter((r) => findKeywordHits(value, r.terms).length > 0).map((r) => r.terms[0]!), [value, rules]);
  const words = value.trim() ? value.trim().split(/\s+/).length : 0;

  function sel() {
    const el = ref.current;
    return el ? { s: el.selectionStart, e: el.selectionEnd } : { s: value.length, e: value.length };
  }

  function edit(next: string, from: number, to: number) {
    setValue(next);
    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(from, to);
    });
  }

  function wrap(before: string, after: string, placeholder: string) {
    const { s, e } = sel();
    const body = value.slice(s, e) || placeholder;
    edit(value.slice(0, s) + before + body + after + value.slice(e), s + before.length, s + before.length + body.length);
  }

  /** Applies a block prefix (heading, list, quote, or none) to every line the selection touches. */
  function setBlock(prefix: string) {
    const { s, e } = sel();
    const ls = s === 0 ? 0 : value.lastIndexOf("\n", s - 1) + 1;
    let le = value.indexOf("\n", e);
    if (le === -1) le = value.length;
    const block = value
      .slice(ls, le)
      .split("\n")
      .map((l) => (l.trim() ? prefix + l.replace(/^\s*(#{2,6}\s+|[-*]\s+|\d+[.)]\s+|>\s?)/, "") : l))
      .join("\n");
    edit(value.slice(0, ls) + block + value.slice(le), ls, ls + block.length);
  }

  function insertAtCursor(md: string) {
    const { s, e } = sel();
    edit(value.slice(0, s) + md + value.slice(e), s + md.length, s + md.length);
  }

  /** Pasting from a website, Google Docs or Word keeps links, headings, bold text and lists. */
  function onPaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const html = e.clipboardData.getData("text/html");
    if (!html) return;
    const md = pastedHtmlToMarkdown(html);
    if (!md) return;
    e.preventDefault();
    const { s, e: end } = sel();
    const before = value.slice(0, s);
    const sep = before && !before.endsWith("\n\n") ? (before.endsWith("\n") ? "\n" : "\n\n") : "";
    const next = before + sep + md + "\n\n" + value.slice(end);
    const caret = before.length + sep.length + md.length;
    edit(next, caret, caret);
  }

  function insertImage() {
    const url = window.prompt("رابط الصورة (https://... أو /media/...)")?.trim();
    if (!url || !/^(https?:\/\/|\/)/.test(url)) return;
    const alt = (window.prompt("وصف الصورة (يفيد محركات البحث)") ?? "").replace(/[[\]]/g, "");
    insertAtCursor(`\n\n![${alt}](${url})\n\n`);
  }

  function insertExternal() {
    const url = window.prompt("الرابط الخارجي (يجب أن يبدأ بـ https://)")?.trim();
    if (!url || !/^https?:\/\//i.test(url)) return;
    const { s, e } = sel();
    const body = (value.slice(s, e) || "النص").replace(/[[\]]/g, "");
    const md = `[${body}](${url})`;
    edit(value.slice(0, s) + md + value.slice(e), s, s + md.length);
  }

  function insertInternal(href: string, label: string) {
    const { s, e } = sel();
    const body = (value.slice(s, e) || label).replace(/[[\]]/g, "");
    const md = `[${body}](${href})`;
    edit(value.slice(0, s) + md + value.slice(e), s, s + md.length);
  }

  const btn = "rounded-md border border-black/10 bg-white px-2.5 py-1 text-xs text-ink hover:border-navy hover:text-navy";

  return (
    <div hidden={hidden} className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" className={btn} onClick={() => setBlock("")}>نص عادي</button>
        <button type="button" className={btn} onClick={() => setBlock("## ")}>H2</button>
        <button type="button" className={btn} onClick={() => setBlock("### ")}>H3</button>
        <button type="button" className={btn} onClick={() => setBlock("#### ")}>H4</button>
        <button type="button" className={cn(btn, "font-bold")} onClick={() => wrap("**", "**", "نص")}>عريض</button>
        <button type="button" className={btn} onClick={() => setBlock("- ")}>قائمة</button>
        <button type="button" className={btn} onClick={() => setBlock("> ")}>اقتباس</button>
        <button type="button" className={btn} onClick={insertImage}>صورة</button>
        <select
          aria-label="رابط داخلي"
          className={cn(btn, "max-w-48")}
          value=""
          onChange={(e) => {
            const t = targets[Number(e.target.value)];
            if (t) insertInternal(locale === "ar" ? t.hrefAr : t.hrefEn, locale === "ar" ? t.labelAr : t.labelEn);
          }}
        >
          <option value="">رابط داخلي…</option>
          {(["articles", "projects", "pages"] as const).map((g) => (
            <optgroup key={g} label={g === "articles" ? "المقالات" : g === "projects" ? "العقارات" : "صفحات الموقع"}>
              {targets.map((t, i) => (t.group === g ? <option key={i} value={i}>{locale === "ar" ? t.labelAr : t.labelEn}</option> : null))}
            </optgroup>
          ))}
        </select>
        <button type="button" className={btn} onClick={insertExternal}>رابط خارجي</button>
        <span className="mx-1 h-5 w-px bg-black/10" aria-hidden />
        {(["write", "split", "preview"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={cn(btn, mode === m && "border-navy bg-navy/5 text-navy")}
          >
            {m === "write" ? "كتابة" : m === "split" ? "جنب إلى جنب" : "معاينة"}
          </button>
        ))}
      </div>

      <div className={cn("grid gap-4", mode === "split" && "lg:grid-cols-2")}>
        {/* Always mounted so the value is submitted in every view mode; hidden in preview. */}
        <textarea
          ref={ref}
          name={name}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onPaste={onPaste}
          placeholder={locale === "ar" ? "اكتب المقال أو الصق المحتوى هنا، والروابط والعناوين تفضل زي ما هي" : "Write or paste the article here; links and headings are kept"}
          dir={dir}
          rows={18}
          className={cn("field leading-7", mode === "preview" && "hidden")}
          aria-label={locale === "ar" ? "نص المقال (عربي)" : "Article body (English)"}
        />
        {mode !== "write" && (
          <div dir={dir} className="prose-body max-h-[70vh] overflow-auto rounded-xl border border-black/10 bg-white p-5" dangerouslySetInnerHTML={{ __html: parsed.html || "<p class=\"text-muted\">لا يوجد نص للمعاينة</p>" }} />
        )}
      </div>

      {linkIssues.length > 0 && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-medium">روابط تحتاج إصلاحاً قبل النشر ({linkIssues.length})</p>
          <ul className="mt-2 list-disc space-y-1 ps-5">
            {linkIssues.slice(0, 8).map((i, n) => (
              <li key={n}>سطر {i.line}: {i.reason} <span className="text-red-600">({i.text})</span></li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-xs text-muted">
        الصيغة: <code dir="ltr">## عنوان</code> · <code dir="ltr">**عريض**</code> · <code dir="ltr">- قائمة</code> · <code dir="ltr">&gt; اقتباس</code> · <code dir="ltr">[نص](رابط)</code>. افصل الفقرات بسطر فارغ.
      </p>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-black/10 p-4 text-sm">
          <p className="font-medium text-navy">إحصاءات</p>
          <p className="mt-2 text-muted">{words} كلمة · {readingMinutes(value)} دقيقة قراءة</p>
        </div>
        <div className="rounded-xl border border-black/10 p-4 text-sm">
          <p className="font-medium text-navy">فهرس المحتوى</p>
          {parsed.headings.length ? (
            <ul className="mt-2 space-y-1">
              {parsed.headings.map((h) => (
                <li key={h.id} className={cn("text-muted", h.level === 3 && "ps-3", h.level === 4 && "ps-6")}>{h.text}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-muted">أضف عناوين H2 لتظهر هنا.</p>
          )}
        </div>
        <div className="rounded-xl border border-black/10 p-4 text-sm">
          <p className="font-medium text-navy">الكلمات المفتاحية في النص</p>
          {found.length ? (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {found.map((t) => (
                <li key={t} className="rounded-full bg-sand px-2.5 py-0.5 text-xs text-navy">{t}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-muted">لا توجد كلمات مفتاحية مطابقة.</p>
          )}
          <p className="mt-2 text-xs text-muted">تُربط الكلمة أول مرة تظهر فيها فقط.</p>
        </div>
      </div>
    </div>
  );
}
