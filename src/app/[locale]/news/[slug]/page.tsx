import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { ArticleCard, articleHref } from "@/components/site/ArticleCard";
import { getKeywordRules } from "@/lib/cms/keywords";
import { readingMinutes, renderMarkdown } from "@/lib/cms/markdown";
import { getRelatedArticles } from "@/lib/cms/public";
import { formatDate } from "@/lib/format";
import { isLocale, pick, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { findRedirect, getArticleBySlug } from "@/lib/public-data";
import { absoluteUrl, buildMetadata, jsonLdScript } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; slug: string }> };

async function load(locale: Locale, raw: string) {
  const slug = decodeURIComponent(raw);
  const a = await getArticleBySlug(locale, slug);
  if (a) return a;
  const r = await findRedirect(`/${locale}/news/${slug}`);
  if (r) permanentRedirect(r.toPath);
  notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const a = await load(locale, slug);
  return buildMetadata({
    locale,
    type: "article",
    title: pick(a, "seoTitle", locale) || pick(a, "title", locale),
    description: pick(a, "seoDescription", locale) || pick(a, "excerpt", locale),
    paths: { ar: `/ar/news/${encodeURIComponent(a.slugAr)}`, en: `/en/news/${encodeURIComponent(a.slugEn)}` },
    image: a.coverImage?.url,
  });
}

export default async function ArticlePage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  const a = await load(locale, slug);
  const title = pick(a, "title", locale);
  // Keyword auto-links: rules are per language, and an article can opt out of them.
  const body = pick(a, "body", locale);
  const path = articleHref(locale, a);
  const rules = a.autoLinkDisabled ? [] : await getKeywordRules(locale);
  const rendered = body ? renderMarkdown(body, { keywords: rules, currentPath: path }) : null;
  const related = body ? await getRelatedArticles({ id: a.id, locale, body, rules }) : [];
  const ld = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: title,
    datePublished: a.publishedAt?.toISOString(),
    dateModified: a.updatedAt.toISOString(),
    image: a.coverImage ? [absoluteUrl(a.coverImage.url)] : undefined,
    publisher: { "@type": "Organization", name: t.brand.name, logo: { "@type": "ImageObject", url: absoluteUrl("/brand/logo-navy.png") } },
    mainEntityOfPage: absoluteUrl(path),
  };
  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(ld) }} />
      <header className="bg-beige-50">
        <div className="container-page max-w-3xl py-12">
          <Breadcrumbs items={[{ label: t.common.breadcrumbHome, href: `/${locale}` }, { label: t.news.title, href: `/${locale}/news` }, { label: title }]} />
          <h1 className="mt-6 text-3xl font-bold leading-tight text-navy sm:text-4xl">{title}</h1>
          <p className="mt-4 text-sm text-muted">
            {a.publishedAt && <>{t.news.published} <time dateTime={a.publishedAt.toISOString()}>{formatDate(a.publishedAt, locale)}</time></>}
            {body && <span className="ms-3">· {readingMinutes(body)} {locale === "ar" ? "دقائق قراءة" : "min read"}</span>}
          </p>
        </div>
      </header>
      {a.coverImage && (
        <div className="container-page max-w-4xl">
          <div className="relative -mt-2 aspect-[16/9] overflow-hidden rounded-2xl bg-beige">
            <Image src={a.coverImage.url} alt={pick(a.coverImage, "alt", locale) || title} fill priority sizes="(min-width: 1024px) 896px, 100vw" className="object-cover" />
          </div>
        </div>
      )}
      <div className="container-page max-w-3xl py-12 text-lg text-ink">
        {pick(a, "excerpt", locale) && <p className="mb-8 text-xl leading-9 text-muted">{pick(a, "excerpt", locale)}</p>}
        {rendered && rendered.headings.length >= 2 && (
          <nav aria-label={locale === "ar" ? "فهرس المحتوى" : "Table of contents"} className="mb-10 rounded-2xl bg-beige-50 p-6 text-base">
            <p className="mb-3 font-semibold text-navy">{locale === "ar" ? "فهرس المحتوى" : "In this article"}</p>
            <ol className="space-y-2">
              {rendered.headings.map((h) => (
                <li key={h.id} className={h.level === 2 ? "" : h.level === 3 ? "ps-4" : "ps-8"}>
                  <a href={`#${h.id}`} className="text-muted hover:text-navy">{h.text}</a>
                </li>
              ))}
            </ol>
          </nav>
        )}
        {/* Safe to inject: renderMarkdown escapes every text node and only emits allowed tags and links. */}
        {rendered && <div className="prose-body" dangerouslySetInnerHTML={{ __html: rendered.html }} />}
        <Link href={`/${locale}/news`} className="btn-outline mt-10">{t.news.back}</Link>
        {related.length > 0 && (
          <section className="mt-16 border-t border-black/10 pt-10" aria-labelledby="related-heading">
            <h2 id="related-heading" className="mb-6 text-2xl font-bold text-navy">{locale === "ar" ? "مقالات ذات صلة" : "Related articles"}</h2>
            <div className="grid gap-6 md:grid-cols-3">
              {related.map((r) => <ArticleCard key={r.id} a={r} locale={locale} />)}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}
