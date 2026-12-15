import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/database/prisma";
export async function GET() {
  const s = await getSession();
  const active =
    s?.role === "MEMBER" &&
    s.memberId &&
    (await prisma.ptPlan.findFirst({
      where: { memberId: s.memberId, endedAt: null },
      select: { id: true },
    }));
  return Response.json(Boolean(active), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export const dynamic = "force-dynamic";
