// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";

import { cleanHref, pastedHtmlToMarkdown } from "@/lib/cms/paste";

describe("pastedHtmlToMarkdown", () => {
  it("keeps links inside paragraphs, like the Prof Clinic content", () => {
    const md = pastedHtmlToMarkdown(
      `<h2>عدسات الأسنان</h2><p>توفر لك العيادة خدمة <a href="https://profclinic.sa/ar/services/veneers" title="عدسات">عدسات الأسنان</a> المصممة خصيصاً.</p>`,
    );
    expect(md).toBe(`## عدسات الأسنان\n\nتوفر لك العيادة خدمة [عدسات الأسنان](https://profclinic.sa/ar/services/veneers "عدسات") المصممة خصيصاً.`);
  });

  it("decodes Arabic URLs so the editor stays readable", () => {
    const md = pastedHtmlToMarkdown(`<p><a href="https://aljafil.com/ar/news/%D9%83%D9%8A%D9%81-%D8%A7%D8%B4%D8%AA%D8%B1%D9%8A">كيف اشتري</a></p>`);
    expect(md).toBe("[كيف اشتري](https://aljafil.com/ar/news/كيف-اشتري)");
  });

  it("keeps a link on one line even when the source wraps it", () => {
    const md = pastedHtmlToMarkdown(`<p><a href="/ar/projects/x">الأسئلة\n   الشائعة<br>FAQ</a></p>`);
    expect(md).toBe("[الأسئلة الشائعة FAQ](/ar/projects/x)");
  });

  it("converts lists, bold and quotes", () => {
    const md = pastedHtmlToMarkdown(`<ul><li><strong>تنظيف</strong> عميق</li><li><a href="/ar">رئيسية</a></li></ul><ol><li>أ</li><li>ب</li></ol><blockquote>نص</blockquote>`);
    expect(md).toBe("- **تنظيف** عميق\n- [رئيسية](/ar)\n\n1. أ\n2. ب\n\n> نص");
  });

  it("ignores Google Docs' non-bold wrapper and drops script content", () => {
    const md = pastedHtmlToMarkdown(`<b style="font-weight:normal"><p>نص <a href="https://x.com">رابط</a></p></b><script>alert(1)</script>`);
    expect(md).toBe("نص [رابط](https://x.com)");
  });

  it("returns null for plain text so the normal paste happens", () => {
    expect(pastedHtmlToMarkdown("<span>نص عادي</span>")).toBeNull();
  });
});

describe("cleanHref", () => {
  it("encodes spaces and parentheses that would break markdown", () => {
    expect(cleanHref("/ar/news/a b(c)")).toBe("/ar/news/a%20b%28c%29");
  });
});
