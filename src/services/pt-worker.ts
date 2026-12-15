import { prisma as db } from "@/lib/database/prisma";
import { available } from "./pt-gemini";
import { customFoods } from "./pt-custom";
import { pendingJob, processPending, snapshot } from "./pt-pending";

export async function settleMeal(id: string, planId: string) {
  const meal = await db.ptMeal.findFirst({
    where: { id, planId, plan: { endedAt: null } },
    include: { plan: { select: { member: { select: { birthDate: true } } } } },
  });
  if (!meal) return;
  const job = pendingJob(meal.breakdown);
  const dob = meal.plan.member.birthDate;
  if (!job || !dob || !available(dob) || job.next > Date.now()) return;
  // Short lease protects quota across tabs. A concurrent edit or delete wins.
  const lease = snapshot(job.rows, Date.now() + 45000);
  const claim = await db.ptMeal.updateMany({
    where: { id, planId, breakdown: meal.breakdown },
    data: lease,
  });
  if (!claim.count) return;
  const data = await processPending(
    job,
    await customFoods(meal.description),
    dob,
  );
  await db.ptMeal.updateMany({
    where: { id, planId, breakdown: lease.breakdown },
    data,
  });
}
