import { describe, expect, it } from "vitest";

import { findKeywordHits, readingMinutes, renderMarkdown, safeHref, type KeywordRule } from "@/lib/cms/markdown";

const inheritance: KeywordRule = { terms: ["الميراث", "المواريث"], href: "/ar/topics/al-mirath", title: "الميراث في الإسلام" };

describe("renderMarkdown: safety", () => {
  it("escapes raw HTML instead of emitting it", () => {
    const { html } = renderMarkdown("<script>alert(1)</script> نص");
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
  });

  it("drops links with unsafe schemes and keeps the text", () => {
    const { html } = renderMarkdown("[اضغط هنا](javascript:alert(1))");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("اضغط هنا");
  });

  it("allows http(s), mailto, tel and same-site paths only", () => {
    expect(safeHref("https://example.com")).toBe("https://example.com");
    expect(safeHref("mailto:info@aljafil.com")).toBe("mailto:info@aljafil.com");
    expect(safeHref("tel:0570800002")).toBe("tel:0570800002");
    expect(safeHref("/ar/projects/x")).toBe("/ar/projects/x");
    expect(safeHref("//evil.example")).toBeNull();
    expect(safeHref("data:text/html,x")).toBeNull();
  });

  it("adds rel and target to external links", () => {
    const { html } = renderMarkdown("[موقع](https://example.com \"عنوان\")");
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
    expect(html).toContain('title="عنوان"');
  });
});

describe("renderMarkdown: structure", () => {
  it("gives headings ids and returns them for the table of contents", () => {
    const { html, headings } = renderMarkdown("## مقدمة\n\nنص\n\n### مقدمة\n\n#### تفاصيل");
    expect(headings.map((h) => [h.level, h.text, h.id])).toEqual([
      [2, "مقدمة", "مقدمة"],
      [3, "مقدمة", "مقدمة-2"],
      [4, "تفاصيل", "تفاصيل"],
    ]);
    expect(html).toContain('<h2 id="مقدمة">مقدمة</h2>');
  });

  it("renders bulleted and numbered lists, quotes and bold text", () => {
    const { html } = renderMarkdown("- أول\n- ثانٍ\n\n1. خطوة\n2. خطوة\n\n> اقتباس\n\nنص **مهم**");
    expect(html).toContain("<ul><li>أول</li><li>ثانٍ</li></ul>");
    expect(html).toContain("<ol><li>خطوة</li><li>خطوة</li></ol>");
    expect(html).toContain("<blockquote><p>اقتباس</p></blockquote>");
    expect(html).toContain("<strong>مهم</strong>");
  });

  it("renders images only from safe sources", () => {
    expect(renderMarkdown("![صورة](/media/a.jpg)").html).toContain('<img src="/media/a.jpg"');
    expect(renderMarkdown("![x](javascript:alert(1))").html).not.toContain("<img");
  });

  it("estimates reading time with a one-minute minimum", () => {
    expect(readingMinutes("كلمة")).toBe(1);
    expect(readingMinutes(Array(401).fill("كلمة").join(" "))).toBe(3);
  });
});

describe("renderMarkdown: keyword auto-linking", () => {
  it("links only the first occurrence of a keyword", () => {
    const { html, autoLinked } = renderMarkdown("الميراث أول. ثم الميراث مرة أخرى.", { keywords: [inheritance] });
    expect(html.match(/class="kw-link"/g)).toHaveLength(1);
    expect(autoLinked).toEqual(["الميراث"]);
  });

  it("matches spelling variants and ignores Arabic letter-form differences", () => {
    const rule: KeywordRule = { terms: ["إيجار"], href: "/ar/topics/rent" };
    expect(renderMarkdown("عقد ايجار للشقة", { keywords: [rule] }).html).toContain('href="/ar/topics/rent"');
    const variant: KeywordRule = { terms: ["الزكاة", "زكاه"], href: "/ar/topics/zakat" };
    expect(renderMarkdown("ما هي الزكاه؟", { keywords: [variant] }).html).toContain('href="/ar/topics/zakat"');
  });

  it("matches whole words only", () => {
    const rule: KeywordRule = { terms: ["بيت"], href: "/ar/topics/house" };
    expect(renderMarkdown("بيتنا كبير", { keywords: [rule] }).html).not.toContain("kw-link");
    expect(renderMarkdown("هذا بيت كبير", { keywords: [rule] }).html).toContain("kw-link");
  });

  it("never links inside headings or existing links", () => {
    const { html } = renderMarkdown("## الميراث\n\n[الميراث](/ar/news/x)", { keywords: [inheritance] });
    expect(html).not.toContain("kw-link");
  });

  it("respects the per-article cap and the page's own path", () => {
    const a: KeywordRule = { terms: ["عقار"], href: "/ar/topics/a" };
    const b: KeywordRule = { terms: ["شقة"], href: "/ar/news/self" };
    const capped = renderMarkdown("عقار وشقة", { keywords: [a, b], maxAutoLinks: 1 });
    expect(capped.autoLinked).toEqual(["عقار"]);
    const self = renderMarkdown("عقار وشقة", { keywords: [a, b], currentPath: "/ar/news/self" });
    expect(self.autoLinked).toEqual(["عقار"]);
  });

  it("keeps the original text, including harakat, intact inside the link", () => {
    const rule: KeywordRule = { terms: ["الميراث"], href: "/ar/topics/m" };
    const { html } = renderMarkdown("عن المِيرَاث في الإسلام", { keywords: [rule] });
    expect(html).toContain(">المِيرَاث</a>");
  });
});

describe("findKeywordHits", () => {
  it("reports which terms appear in the text", () => {
    expect(findKeywordHits("المواريث و الوصية", ["الميراث", "المواريث", "الوصية"])).toEqual(["المواريث", "الوصية"]);
  });
});
