/**
 * Dependency-free, safe markdown renderer for article bodies.
 *
 * - All text is HTML-escaped before it is emitted; raw HTML is never passed through.
 * - Only http(s), mailto, tel and same-site relative links are allowed.
 * - Every heading (## / ### / ####) gets a stable id, returned for the table of contents.
 * - Keyword auto-linking: each keyword is linked at its first occurrence only, whole words only,
 *   never inside headings or existing links, ignoring Arabic spelling variants (أ/إ/آ/ا, ة/ه, ى/ي)
 *   and letter case. A per-article cap applies, and a page never links to itself.
 */

export type Heading = { level: 2 | 3 | 4; text: string; id: string };

export type KeywordRule = {
  /** Main term first, then its spelling variants (already filtered for the article's language). */
  terms: string[];
  href: string;
  title?: string | null;
  external?: boolean;
};

export type RenderOptions = {
  keywords?: KeywordRule[];
  maxAutoLinks?: number;
  /** Path of the page being rendered; keywords pointing at it are not linked. */
  currentPath?: string;
};

export type RenderResult = {
  html: string;
  headings: Heading[];
  /** Terms that were auto-linked, in document order. */
  autoLinked: string[];
};

export const DEFAULT_MAX_AUTO_LINKS = 10;

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESC[c]!);
}

/** Arabic harakat, tatweel and superscript alef: ignored when matching. */
const DIACRITIC = /[\u064B-\u065F\u0670\u0640]/;
const WORD_CHAR = /[\p{L}\p{N}]/u;

function foldChar(ch: string): string {
  if (ch === "أ" || ch === "إ" || ch === "آ" || ch === "ٱ") return "ا";
  if (ch === "ة") return "ه";
  if (ch === "ى") return "ي";
  return ch.toLowerCase();
}

type Folded = { text: string; map: number[] };

/**
 * Normalised copy of `s` plus a map from each normalised UTF-16 index back to the
 * original index, so matches found in the folded text can be cut out of the original.
 */
export function fold(s: string): Folded {
  let text = "";
  const map: number[] = [];
  let i = 0;
  for (const ch of s) {
    const at = i;
    i += ch.length;
    if (DIACRITIC.test(ch)) continue;
    const f = foldChar(ch);
    text += f;
    for (let k = 0; k < f.length; k++) map.push(at);
  }
  map.push(s.length);
  return { text, map };
}

function isWordAt(s: string, i: number): boolean {
  return i >= 0 && i < s.length && WORD_CHAR.test(s[i]!);
}

function findWord(hay: string, needle: string, from: number): number {
  let pos = hay.indexOf(needle, from);
  while (pos !== -1) {
    if (!isWordAt(hay, pos - 1) && !isWordAt(hay, pos + needle.length)) return pos;
    pos = hay.indexOf(needle, pos + 1);
  }
  return -1;
}

/** Which of the given terms occur in `text` as whole words (spelling variants ignored). */
export function findKeywordHits(text: string, terms: string[]): string[] {
  const hay = fold(text).text;
  return terms.filter((t) => {
    const needle = fold(t.trim()).text;
    return needle !== "" && findWord(hay, needle, 0) !== -1;
  });
}

/** Allowed link targets: https/http, mailto, tel, or a same-site path. Anything else yields null. */
export function safeHref(url: string): string | null {
  const u = url.trim();
  if (/^https?:\/\//i.test(u) || /^mailto:/i.test(u) || /^tel:/i.test(u)) return u;
  if (u.startsWith("/") && !u.startsWith("//")) return u;
  return null;
}

export function readingMinutes(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

function headingId(text: string, used: Set<string>): string {
  const base =
    text
      .normalize("NFKC")
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "section";
  let id = base;
  let n = 1;
  while (used.has(id)) id = `${base}-${++n}`;
  used.add(id);
  return id;
}

function linkTag(href: string, text: string, title: string | null | undefined, external: boolean, cls?: string): string {
  const attrs = [
    `href="${esc(href)}"`,
    cls ? `class="${cls}"` : "",
    title ? `title="${esc(title)}"` : "",
    external ? `target="_blank" rel="noopener noreferrer nofollow"` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `<a ${attrs}>${esc(text)}</a>`;
}

type CompiledRule = { idx: number; rule: KeywordRule; needles: string[] };
type LinkState = { rules: CompiledRule[]; linked: Set<number>; count: number; max: number; autoLinked: string[] };

function compile(opts: RenderOptions): LinkState {
  const rules: CompiledRule[] = [];
  for (const rule of opts.keywords ?? []) {
    if (opts.currentPath && rule.href === opts.currentPath) continue;
    const needles = rule.terms.map((t) => fold(t.trim()).text).filter(Boolean);
    if (needles.length === 0) continue;
    rules.push({ idx: rules.length, rule, needles });
  }
  return { rules, linked: new Set(), count: 0, max: opts.maxAutoLinks ?? DEFAULT_MAX_AUTO_LINKS, autoLinked: [] };
}

/** Auto-link the first remaining occurrence of each keyword inside one plain-text segment. */
function linkifyText(seg: string, st: LinkState): string {
  if (st.count >= st.max || st.rules.length === 0) return esc(seg);
  const f = fold(seg);
  let html = "";
  let origCursor = 0;
  let fromF = 0;
  while (st.count < st.max) {
    let best: { start: number; end: number; r: CompiledRule } | null = null;
    for (const r of st.rules) {
      if (st.linked.has(r.idx)) continue;
      for (const n of r.needles) {
        const pos = findWord(f.text, n, fromF);
        if (pos === -1) continue;
        if (!best || pos < best.start || (pos === best.start && pos + n.length > best.end)) {
          best = { start: pos, end: pos + n.length, r };
        }
      }
    }
    if (!best) break;
    const from = f.map[best.start]!;
    const to = f.map[best.end]!;
    html += esc(seg.slice(origCursor, from)) + linkTag(best.r.rule.href, seg.slice(from, to), best.r.rule.title, !!best.r.rule.external, "kw-link");
    origCursor = to;
    fromF = best.end;
    st.linked.add(best.r.idx);
    st.count++;
    st.autoLinked.push(best.r.rule.terms[0] ?? "");
  }
  return html + esc(seg.slice(origCursor));
}

const INLINE = /\[([^\]\n]+)\]\(([^)\s]+)(?:\s+"([^"\n]*)")?\)|\*\*([^*\n]+)\*\*/g;

function inline(raw: string, st: LinkState): string {
  let html = "";
  let last = 0;
  for (const m of raw.matchAll(INLINE)) {
    const at = m.index ?? 0;
    html += linkifyText(raw.slice(last, at), st);
    if (m[1] !== undefined) {
      const href = safeHref(m[2]!);
      html += href ? linkTag(href, m[1], m[3], /^https?:\/\//i.test(href)) : esc(m[1]);
    } else {
      html += `<strong>${esc(m[4]!)}</strong>`;
    }
    last = at + m[0].length;
  }
  return html + linkifyText(raw.slice(last), st);
}

/** Render an article body. Output HTML is safe to inject: every text node is escaped. */
export function renderMarkdown(src: string, opts: RenderOptions = {}): RenderResult {
  const st = compile(opts);
  const headings: Heading[] = [];
  const ids = new Set<string>();
  const out: string[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let quote: string[] = [];

  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${para.map((l) => inline(l, st)).join("<br>")}</p>`);
      para = [];
    }
  };
  const flushList = () => {
    if (list) {
      const tag = list.ordered ? "ol" : "ul";
      out.push(`<${tag}>${list.items.map((i) => `<li>${inline(i, st)}</li>`).join("")}</${tag}>`);
      list = null;
    }
  };
  const flushQuote = () => {
    if (quote.length) {
      out.push(`<blockquote><p>${quote.map((l) => inline(l, st)).join("<br>")}</p></blockquote>`);
      quote = [];
    }
  };
  const flushAll = () => {
    flushPara();
    flushList();
    flushQuote();
  };

  for (const raw of src.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flushAll();
      continue;
    }

    const heading = /^(#{2,4})\s+(.+)$/.exec(line);
    if (heading) {
      flushAll();
      const level = heading[1]!.length as 2 | 3 | 4;
      const text = heading[2]!.trim();
      const id = headingId(text, ids);
      headings.push({ level, text, id });
      out.push(`<h${level} id="${esc(id)}">${esc(text)}</h${level}>`);
      continue;
    }

    const image = /^!\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"[^"\n]*")?\)$/.exec(line);
    if (image) {
      flushAll();
      const src = safeHref(image[2]!);
      if (src) out.push(`<figure><img src="${esc(src)}" alt="${esc(image[1]!)}" loading="lazy" decoding="async" /></figure>`);
      continue;
    }

    const ul = /^[-*]\s+(.+)$/.exec(line);
    const ol = /^\d+[.)]\s+(.+)$/.exec(line);
    if (ul || ol) {
      flushPara();
      flushQuote();
      const ordered = !!ol;
      if (list && list.ordered !== ordered) flushList();
      if (!list) list = { ordered, items: [] };
      list.items.push((ul ?? ol)![1]!);
      continue;
    }

    const q = /^>\s?(.*)$/.exec(line);
    if (q) {
      flushPara();
      flushList();
      quote.push(q[1]!);
      continue;
    }

    flushList();
    flushQuote();
    para.push(line);
  }
  flushAll();

  return { html: out.join("\n"), headings, autoLinked: st.autoLinked };
}

/** Lines of the editor's source that start a heading, for the table of contents preview. */
export function tocOf(src: string): Heading[] {
  return renderMarkdown(src).headings;
}
