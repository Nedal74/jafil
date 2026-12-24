import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ArticleCard } from "@/components/site/ArticleCard";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { EmptyState } from "@/components/site/EmptyState";
import { keywordRule } from "@/lib/cms/keywords";
import { getArticlesForTerms, getTopicKeyword } from "@/lib/cms/public";
import { isLocale, pick, type Locale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { buildMetadata } from "@/lib/seo";

type Props = { params: Promise<{ locale: string; slug: string }> };

async function load(locale: Locale, raw: string) {
  const k = await getTopicKeyword(decodeURIComponent(raw));
  if (!k) notFound();
  return k;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const k = await load(locale, slug);
  const title = pick(k, "term", locale);
  return buildMetadata({
    locale,
    title,
    description: pick(k, "description", locale) || null,
    paths: { ar: `/ar/topics/${encodeURIComponent(k.slug)}`, en: `/en/topics/${encodeURIComponent(k.slug)}` },
  });
}

/** Keyword page: its description, and every published article that discusses it. */
export default async function TopicPage({ params }: Props) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  const k = await load(locale, slug);
  const title = pick(k, "term", locale);
  const description = pick(k, "description", locale);
  const terms = keywordRule(k, locale)?.terms ?? [title];
  const articles = await getArticlesForTerms(terms, locale);

  return (
    <>
      <header className="bg-beige-50">
        <div className="container-page max-w-3xl py-12">
          <Breadcrumbs items={[{ label: t.common.breadcrumbHome, href: `/${locale}` }, { label: t.news.title, href: `/${locale}/news` }, { label: title }]} />
          <h1 className="mt-6 text-3xl font-bold leading-tight text-navy sm:text-4xl">{title}</h1>
          {description && <p className="mt-4 text-lg leading-8 text-muted">{description}</p>}
        </div>
      </header>
      <section className="container-page max-w-5xl py-12">
        {articles.length ? (
          <>
            <h2 className="mb-6 text-xl font-semibold text-navy">{locale === "ar" ? "المقالات المرتبطة" : "Related articles"}</h2>
            <div className="grid gap-6 md:grid-cols-3">
              {articles.map((a) => <ArticleCard key={a.id} a={a} locale={locale} />)}
            </div>
          </>
        ) : (
          <EmptyState text={locale === "ar" ? "لا توجد مقالات في هذا الموضوع بعد." : "No articles on this topic yet."} />
        )}
        <Link href={`/${locale}/news`} className="btn-outline mt-10">{t.news.back}</Link>
      </section>
    </>
  );
}
