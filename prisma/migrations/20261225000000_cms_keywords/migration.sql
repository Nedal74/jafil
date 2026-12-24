-- CMS: legal review gate, per-article auto-link switch, and keywords (topics / site pages / external links)

-- CreateEnum
CREATE TYPE "KeywordKind" AS ENUM ('TOPIC', 'SITE_PAGE', 'EXTERNAL');

-- AlterTable
ALTER TABLE "Article"
    ADD COLUMN "legalReviewed" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "autoLinkDisabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Keyword" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "termAr" TEXT NOT NULL,
    "termEn" TEXT NOT NULL,
    "variantsAr" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "variantsEn" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "titleAr" TEXT,
    "titleEn" TEXT,
    "descriptionAr" TEXT,
    "descriptionEn" TEXT,
    "kind" "KeywordKind" NOT NULL DEFAULT 'TOPIC',
    "pagePath" TEXT,
    "externalUrl" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "autoLink" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Keyword_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Keyword_slug_key" ON "Keyword"("slug");

-- RLS: same posture as the other tables (only the server, via the service role, reads and writes)
ALTER TABLE "Keyword" ENABLE ROW LEVEL SECURITY;
