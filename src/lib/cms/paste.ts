/**
 * Converts pasted HTML (from a website, Google Docs, Word, another CMS) into the article
 * markdown, keeping links, headings, bold text, lists, quotes and images.
 * Runs in the browser; takes a parsed DOM so it can be tested with any DOM implementation.
 */

const SKIP = new Set(["SCRIPT", "STYLE", "META", "LINK", "TITLE", "NOSCRIPT", "TEMPLATE", "svg"]);
const BLOCK = new Set(["P", "DIV", "SECTION", "ARTICLE", "HEADER", "FOOTER", "MAIN", "ASIDE", "TABLE", "TR", "FIGURE", "FIGCAPTION", "DL", "DD", "DT"]);

/** Readable, markdown-safe href: Arabic shown as letters, spaces and parentheses kept encoded. */
export function cleanHref(href: string): string {
  let h = href.trim();
  try {
    h = decodeURI(h);
  } catch {
    // keep as written
  }
  return h.replace(/\s/g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
}

function isBold(el: Element): boolean {
  const tag = el.tagName.toUpperCase();
  const weight = (el.getAttribute("style") ?? "").match(/font-weight\s*:\s*(\w+)/i)?.[1]?.toLowerCase();
  if (weight === "normal" || weight === "400") return false; // Google Docs wraps everything in <b style="font-weight:normal">
  return tag === "B" || tag === "STRONG" || weight === "bold" || weight === "700" || weight === "600" || weight === "800";
}

function inlineText(node: Node, inLink = false): string {
  if (node.nodeType === 3) return (node.textContent ?? "").replace(/\s+/g, " ");
  if (node.nodeType !== 1) return "";
  const el = node as Element;
  const tag = el.tagName.toUpperCase();
  if (SKIP.has(el.tagName) || SKIP.has(tag)) return "";
  if (tag === "BR") return inLink ? " " : "\n";
  const inner = Array.from(el.childNodes).map((c) => inlineText(c, inLink || tag === "A")).join("");

  if (tag === "A" && !inLink) {
    const href = el.getAttribute("href") ?? "";
    const text = inner.replace(/\s+/g, " ").replace(/[[\]]/g, "").trim();
    if (!text) return "";
    if (!href || href.startsWith("javascript:")) return text;
    const title = (el.getAttribute("title") ?? "").replace(/"/g, "").trim();
    return `[${text}](${cleanHref(href)}${title ? ` "${title}"` : ""})`;
  }
  if (isBold(el) && !inLink) {
    const t = inner.trim();
    if (!t || t.startsWith("[")) return inner; // don't wrap links in bold markers
    const lead = inner.match(/^\s*/)?.[0] ?? "";
    const trail = inner.match(/\s*$/)?.[0] ?? "";
    return `${lead}**${t}**${trail}`;
  }
  return inner;
}

function tidy(s: string): string {
  return s
    .split("\n")
    .map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim())
    .join("\n")
    .trim();
}

function blocks(node: Node, out: string[], ordered: { n: number } | null = null): void {
  let buffer = "";
  const flush = () => {
    const t = tidy(buffer);
    if (t) out.push(t);
    buffer = "";
  };

  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType !== 1) {
      buffer += inlineText(child);
      continue;
    }
    const el = child as Element;
    const tag = el.tagName.toUpperCase();
    if (SKIP.has(el.tagName) || SKIP.has(tag)) continue;

    const heading = /^H([1-6])$/.exec(tag);
    if (heading) {
      flush();
      const level = Math.min(4, Math.max(2, Number(heading[1])));
      const text = tidy(inlineText(el)).replace(/\n+/g, " ").replace(/\*\*/g, "");
      // Headings are plain text in the renderer, so links inside them keep only their text.
      const plain = text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
      if (plain) out.push(`${"#".repeat(level)} ${plain}`);
      continue;
    }
    if (tag === "UL" || tag === "OL") {
      flush();
      const items: string[] = [];
      let n = 1;
      for (const li of Array.from(el.children)) {
        if (li.tagName.toUpperCase() !== "LI") continue;
        const text = tidy(inlineText(li)).replace(/\n+/g, " ");
        if (text) items.push(tag === "OL" ? `${n++}. ${text}` : `- ${text}`);
      }
      if (items.length) out.push(items.join("\n"));
      continue;
    }
    if (tag === "BLOCKQUOTE") {
      flush();
      const text = tidy(inlineText(el));
      if (text) out.push(text.split("\n").map((l) => `> ${l}`).join("\n"));
      continue;
    }
    if (tag === "IMG") {
      flush();
      const src = el.getAttribute("src") ?? "";
      if (/^(https?:\/\/|\/)/.test(src)) out.push(`![${(el.getAttribute("alt") ?? "").replace(/[[\]]/g, "")}](${cleanHref(src)})`);
      continue;
    }
    if (tag === "HR") {
      flush();
      continue;
    }
    if (BLOCK.has(tag) || tag === "LI" || tag === "TD" || tag === "TH" || tag === "BODY" || tag === "HTML") {
      flush();
      const hasBlockChild = Array.from(el.children).some((c) => {
        const t = c.tagName.toUpperCase();
        return BLOCK.has(t) || /^H[1-6]$/.test(t) || t === "UL" || t === "OL" || t === "BLOCKQUOTE" || t === "IMG";
      });
      if (hasBlockChild) blocks(el, out, ordered);
      else {
        const t = tidy(inlineText(el));
        if (t) out.push(t);
      }
      continue;
    }
    buffer += inlineText(el);
  }
  flush();
}

/** Article markdown for a pasted HTML document (already parsed into `root`). */
export function htmlToMarkdown(root: Node): string {
  const out: string[] = [];
  blocks(root, out);
  return out.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Browser helper: markdown for an HTML clipboard string, or null when it has nothing worth keeping. */
export function pastedHtmlToMarkdown(html: string): string | null {
  if (typeof DOMParser === "undefined") return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const hasStructure = doc.body.querySelector("a[href], h1, h2, h3, h4, h5, h6, ul, ol, strong, b, blockquote, img");
  if (!hasStructure) return null;
  const md = htmlToMarkdown(doc.body);
  return md || null;
}
