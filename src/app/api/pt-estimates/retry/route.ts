import { prisma } from "@/lib/database/prisma";
import { available } from "@/services/pt-gemini";
import { pendingJob, pendingPrefix } from "@/services/pt-pending";
import { settleMeal } from "@/services/pt-worker";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return new Response(null, { status: 401 });

  // Backstop for members who close the app before a service outage clears.
  const meals = await prisma.ptMeal.findMany({
    where: {
      breakdown: { startsWith: pendingPrefix },
      createdAt: { gte: new Date(Date.now() - 7 * 86400000) },
      plan: { endedAt: null },
    },
    select: {
      id: true, planId: true, breakdown: true,
      plan: { select: { member: { select: { birthDate: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const deadline = Date.now() + 90000;
  let attempted = 0;
  for (const meal of meals) {
    if (Date.now() >= deadline || attempted >= 20) break;
    const job = pendingJob(meal.breakdown);
    if (!job || job.next > Date.now() || !available(meal.plan.member.birthDate)) continue;
    await settleMeal(meal.id,meal.planId);
    attempted++;
  }
  return Response.json({ attempted });
}
