/**
 * Link hygiene for article bodies. Pure functions, shared by the editor (live warnings)
 * and the server (normalise on save, block publishing while links are broken).
 */

export type LinkIssue = { line: number; text: string; reason: string };

const LINK = /\[([^\]\n]*)\]\(([^)\n]*)\)/g;
const ABSOLUTE = /\]\((https?:\/\/[^)\s/]+)([^)\s]*)\)/g;

/** Path used for comparisons: query and hash dropped, percent-encoding decoded, no trailing slash. */
export function canonPath(p: string): string {
  let s = p.split(/[?#]/)[0] ?? "";
  try {
    s = decodeURI(s);
  } catch {
    // malformed escape: compare as written
  }
  return s.replace(/\/+$/, "") || "/";
}

function hrefOf(inner: string): string {
  return inner.trim().split(/\s+"/)[0]!.trim();
}

/** Turns absolute links to this site (https://aljafil.com/ar/news/x) into site-relative ones. */
export function normalizeLinks(src: string, siteHosts: string[]): string {
  const hosts = siteHosts.map((h) => h.toLowerCase().replace(/^www\./, ""));
  return src.replace(ABSOLUTE, (whole, origin: string, rest: string) => {
    try {
      const host = new URL(origin).hostname.toLowerCase().replace(/^www\./, "");
      return hosts.includes(host) ? `](${rest || "/"})` : whole;
    } catch {
      return whole;
    }
  });
}

/** Every problem that would make a link break on the live site. Empty array means the links are fine. */
export function checkLinks(src: string, validPaths: string[], siteHosts: string[]): LinkIssue[] {
  const valid = new Set(validPaths.map(canonPath));
  const issues: LinkIssue[] = [];
  normalizeLinks(src, siteHosts)
    .split("\n")
    .forEach((line, i) => {
      const found = [...line.matchAll(LINK)];
      // Only unclosed brackets count as broken; a plain "[1]" in the text is fine.
      const unclosed = (line.includes("[") && !line.includes("]")) || (/\]\([^)]*$/.test(line) && found.length === 0);
      if (unclosed && found.length === 0) {
        issues.push({ line: i + 1, text: line.trim().slice(0, 80), reason: "رابط غير مكتمل: اكتب النص والرابط في سطر واحد" });
      }
      for (const m of found) {
        const href = hrefOf(m[2]!);
        const text = m[1]!.trim() || "(بدون نص)";
        let reason: string | null = null;
        if (!href) reason = "رابط فارغ";
        else if (href.startsWith("/")) {
          if (!valid.has(canonPath(href))) reason = "رابط داخلي لصفحة غير موجودة أو غير منشورة";
        } else if (!/^(https?:\/\/|mailto:|tel:|#)/i.test(href)) reason = "رابط غير صالح";
        if (reason) issues.push({ line: i + 1, text, reason });
      }
    });
  return issues;
}
