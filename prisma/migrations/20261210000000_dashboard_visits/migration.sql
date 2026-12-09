CREATE TABLE "SiteVisit" (
    "id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "source" TEXT NOT NULL,
    CONSTRAINT "SiteVisit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SiteVisit_day_idx" ON "SiteVisit"("day");
CREATE INDEX "ChatMessage_role_createdAt_idx" ON "ChatMessage"("role", "createdAt");

ALTER TABLE "SiteVisit" ENABLE ROW LEVEL SECURITY;
