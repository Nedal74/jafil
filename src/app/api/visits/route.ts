import { z } from "zod";

import { prisma } from "@/lib/db";
import { isSameOrigin, readJson } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { visitDay, visitSources } from "@/lib/visits";

const schema = z.object({
  id: z.uuid(),
  source: z.string().refine((source) => Object.hasOwn(visitSources, source)),
});

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return new Response(null, { status: 403 });
  const result = schema.safeParse(await readJson(req, 512).catch(() => null));
  if (!result.success) return new Response(null, { status: 400 });

  const limit = await rateLimit("visits", clientIp(req.headers), 60, 600);
  if (!limit.ok) return new Response(null, { status: 429 });
  await prisma.siteVisit.createMany({
    data: { ...result.data, day: visitDay(new Date()) },
    skipDuplicates: true,
  });
  return new Response(null, { status: 204 });
}
