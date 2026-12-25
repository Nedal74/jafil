import { describe, expect, it } from "vitest";

import { canonPath, checkLinks, normalizeLinks } from "@/lib/cms/links";

const hosts = ["aljafil.com", "www.aljafil.com"];
const valid = ["/ar", "/en", "/ar/news/كيف-اشتري", "/ar/projects/x", "/ar/topics/land"];

describe("normalizeLinks", () => {
  it("turns absolute links to this site into relative ones", () => {
    expect(normalizeLinks("[a](https://www.aljafil.com/ar/news/x)", hosts)).toBe("[a](/ar/news/x)");
    expect(normalizeLinks("[a](https://aljafil.com)", hosts)).toBe("[a](/)");
  });

  it("leaves external links alone", () => {
    expect(normalizeLinks("[a](https://example.com/p)", hosts)).toBe("[a](https://example.com/p)");
  });
});

describe("canonPath", () => {
  it("matches encoded and decoded Arabic slugs, ignoring trailing slashes and queries", () => {
    expect(canonPath("/ar/news/%D9%83%D9%8A%D9%81-%D8%A7%D8%B4%D8%AA%D8%B1%D9%8A")).toBe(canonPath("/ar/news/كيف-اشتري"));
    expect(canonPath("/ar/projects/x/?a=1#b")).toBe("/ar/projects/x");
  });
});

describe("checkLinks", () => {
  it("passes valid internal and external links", () => {
    expect(checkLinks("[ا](/ar/projects/x) و[ب](https://example.com) و[ج](#top)", valid, hosts)).toEqual([]);
  });

  it("flags internal links to missing or unpublished pages", () => {
    const issues = checkLinks("ص\n[مقال](/ar/news/غير-موجود)", valid, hosts);
    expect(issues).toEqual([{ line: 2, text: "مقال", reason: "رابط داخلي لصفحة غير موجودة أو غير منشورة" }]);
  });

  it("flags a link broken across lines, like the one pasted from the old editor", () => {
    const issues = checkLinks("[ 1️⃣ الأسئلة الشائعة\n[\n](/ar/projects/x)", valid, hosts);
    expect(issues.map((i) => i.line)).toEqual([1, 2]);
    expect(issues[0]!.reason).toContain("غير مكتمل");
  });

  it("does not treat a plain bracket as a broken link", () => {
    expect(checkLinks("المرجع [1] في النص", valid, hosts)).toEqual([]);
  });

  it("accepts a link whose absolute site URL gets normalised first", () => {
    expect(checkLinks("[مشروع](https://aljafil.com/ar/projects/x)", valid, hosts)).toEqual([]);
  });

  it("flags empty and unrecognised links", () => {
    expect(checkLinks("[x]()", valid, hosts)[0]!.reason).toBe("رابط فارغ");
    expect(checkLinks("[x](ftp://files)", valid, hosts)[0]!.reason).toBe("رابط غير صالح");
  });
});
