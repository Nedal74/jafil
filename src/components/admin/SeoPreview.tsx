"use client";

import { useEffect, useRef, useState } from "react";

type Values = Record<string, string>;

/**
 * Google-style preview of how each language's result will look. It reads the enclosing
 * form's fields, so it stays in step with the title, slug and SEO inputs as they change.
 */
export function SeoPreview() {
  const anchor = useRef<HTMLDivElement>(null);
  const [v, setV] = useState<Values>({});

  useEffect(() => {
    const form = anchor.current?.closest("form");
    if (!form) return;
    const read = () => {
      const d: Values = {};
      for (const el of Array.from(form.elements)) {
        const f = el as HTMLInputElement;
        if (f.name && typeof f.value === "string") d[f.name] = f.value;
      }
      setV(d);
    };
    read();
    form.addEventListener("input", read);
    form.addEventListener("change", read);
    return () => {
      form.removeEventListener("input", read);
      form.removeEventListener("change", read);
    };
  }, []);

  return (
    <div ref={anchor} className="grid gap-4 md:grid-cols-2">
      <Card
        lang="ar"
        title={v.seoTitleAr || v.titleAr || ""}
        description={v.seoDescriptionAr || v.excerptAr || ""}
        path={`/ar/news/${v.slugAr ?? ""}`}
        titleMax={70}
        descMax={170}
        rawTitle={v.seoTitleAr || ""}
        rawDesc={v.seoDescriptionAr || ""}
      />
      <Card
        lang="en"
        title={v.seoTitleEn || v.titleEn || ""}
        description={v.seoDescriptionEn || v.excerptEn || ""}
        path={`/en/news/${v.slugEn ?? ""}`}
        titleMax={70}
        descMax={170}
        rawTitle={v.seoTitleEn || ""}
        rawDesc={v.seoDescriptionEn || ""}
      />
    </div>
  );
}

function Card(p: {
  lang: "ar" | "en";
  title: string;
  description: string;
  path: string;
  titleMax: number;
  descMax: number;
  rawTitle: string;
  rawDesc: string;
}) {
  const t = p.title.slice(0, p.titleMax);
  const d = p.description.slice(0, p.descMax);
  return (
    <div dir={p.lang === "ar" ? "rtl" : "ltr"} className="rounded-xl border border-black/10 bg-white p-4 text-start">
      <p className="text-xs text-muted">معاينة نتائج البحث ({p.lang === "ar" ? "عربي" : "English"})</p>
      <p className="mt-2 truncate text-sm text-[#1a0dab]">{t || "عنوان الصفحة"}</p>
      <p className="truncate text-xs text-[#006621]" dir="ltr">{p.path}</p>
      <p className="mt-1 line-clamp-2 text-sm text-muted">{d || "وصف الصفحة يظهر هنا."}</p>
      <p className="mt-3 text-xs text-muted">
        العنوان {p.rawTitle.length}/{p.titleMax} · الوصف {p.rawDesc.length}/{p.descMax}
        {p.rawTitle.length > p.titleMax ? " · سيُقص العنوان" : ""}
      </p>
    </div>
  );
}
