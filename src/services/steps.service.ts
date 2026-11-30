import { prisma } from "@/lib/database/prisma";
import { AppError } from "@/lib/errors";
import { authoritativeMemberships } from "@/lib/utils/management-memberships";
import { hasActiveMembership, indiaBusinessDate } from "@/lib/utils/point-rules";
import { indiaDayBounds, stepReward, validStepDate } from "@/lib/utils/step-rules";
import { activityAllowance, activityTransaction } from "./activity-rewards.service";

export async function getSteps(memberId: string, now = new Date()) {
  const businessDate = indiaBusinessDate(now);
  const { start, end } = indiaDayBounds(businessDate);
  const [day, vacation, dayVacation, transactions] = await Promise.all([
    prisma.memberStepDay.findUnique({ where: { memberId_businessDate: { memberId, businessDate } } }),
    prisma.memberVacation.findFirst({ where: { memberId, endedAt: null }, orderBy: { startedAt: "desc" } }),
    prisma.memberVacation.findFirst({ where: { memberId, startedAt: { lt: end }, OR: [{ endedAt: null }, { endedAt: { gt: start } }] }, orderBy: { startedAt: "desc" } }),
    prisma.pointTransaction.findMany({ where: { memberId, businessDate, transactionType: { in: ["DAILY_VISIT", "STEP_ACTIVITY"] } } }),
  ]);
  return {
    memberId,
    businessDate: businessDate.toISOString().slice(0, 10),
    steps: day?.steps ?? 0,
    vacation: { active: Boolean(vacation), location: vacation?.location ?? "" },
    eligible: businessDate.getUTCDay() === 0 || Boolean(dayVacation),
    location: dayVacation?.location ?? null,
    activityPoints: transactions.reduce((sum, row) => sum + row.points, 0),
    stepPoints: transactions.filter(row => row.transactionType === "STEP_ACTIVITY").reduce((sum, row) => sum + row.points, 0),
    streakPreserved: transactions.some(row => row.transactionType === "STEP_ACTIVITY"),
    updatedAt: day?.updatedAt.toISOString() ?? null,
  };
}

export async function setVacation(memberId: string, active: boolean, location: string, now = new Date()) {
  const destination = location.trim();
  if (active && (!destination || destination.length > 100)) throw new AppError("DESTINATION_REQUIRED", "Enter your vacation destination (up to 100 characters).");
  await activityTransaction(async tx => {
    // Closing first also makes destination edits explicit historical periods.
    await tx.memberVacation.updateMany({ where: { memberId, endedAt: null }, data: { endedAt: now } });
    if (active) await tx.memberVacation.create({ data: { memberId, location: destination, startedAt: now } });
  });
  const current = await getSteps(memberId, now);
  // Switching on vacation also evaluates steps already synced today.
  return active ? syncSteps(memberId, [{ businessDate: current.businessDate, steps: current.steps }], now) : current;
}

export type StepReading = { businessDate: string; steps: number };

export async function syncSteps(memberId: string, readings: StepReading[], now = new Date()) {
  if (!readings.length || readings.length > 7 || readings.some(row => !validStepDate(row.businessDate, now) || !Number.isInteger(row.steps) || row.steps < 0 || row.steps > 150000)) {
    throw new AppError("INVALID_STEPS", "Send daily sensor totals for the last seven days.");
  }
  await activityTransaction(async tx => {
    const member = await tx.member.findUnique({ where: { id: memberId }, include: { memberships: true } });
    if (!member) throw new AppError("MEMBER_NOT_FOUND", "Member not found.", 404);
    for (const reading of [...readings].sort((a, b) => a.businessDate.localeCompare(b.businessDate))) {
      const businessDate = new Date(`${reading.businessDate}T00:00:00.000Z`);
      const key = { memberId, businessDate };
      const saved = await tx.memberStepDay.findUnique({ where: { memberId_businessDate: key } });
      // Retried, out-of-order and multiple-phone totals never add together.
      const steps = Math.max(saved?.steps ?? 0, reading.steps);
      await tx.memberStepDay.upsert({ where: { memberId_businessDate: key }, create: { ...key, steps }, update: { steps } });
      const { start, end } = indiaDayBounds(businessDate);
      const vacation = await tx.memberVacation.findFirst({
        where: { memberId, startedAt: { lt: end }, OR: [{ endedAt: null }, { endedAt: { gt: start } }] }, orderBy: { startedAt: "desc" },
      });
      const reward = stepReward(steps);
      if (!reward || (businessDate.getUTCDay() !== 0 && !vacation)) continue;
      // Counting is available to everyone. Earning follows the same membership
      // and QR eligibility as attendance, assessed on the activity's day.
      if (!member.qrCodeActive || !hasActiveMembership(authoritativeMemberships(member), start)) continue;
      const referenceKey = `steps:${memberId}:${reading.businessDate}`;
      const previous = await tx.pointTransaction.findUnique({ where: { referenceKey } });
      const extra = await activityAllowance(tx, memberId, businessDate, Math.max(0, reward - (previous?.points ?? 0)));
      if (previous) {
        if (extra) await tx.pointTransaction.update({ where: { referenceKey }, data: { points: { increment: extra } } });
      } else {
        // Historical syncs must not manufacture a fresh 42-hour streak window.
        const createdAt = new Date(Math.min(now.getTime(), end.getTime() - 1));
        await tx.pointTransaction.create({ data: {
          ...key, points: extra, transactionType: "STEP_ACTIVITY", referenceKey, createdAt,
          description: vacation ? `Vacation steps: ${vacation.location}` : "Sunday step achievement",
        } });
      }
    }
  });
  return getSteps(memberId, now);
}
