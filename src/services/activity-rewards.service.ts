import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { remainingActivityPoints } from "@/lib/utils/step-rules";

// Serializable reads include both reward sources. A racing scan/step sync must
// retry against the committed balance instead of each awarding five points.
export async function activityTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20000 });
    } catch (error) {
      if (attempt < 3 && error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code)) continue;
      throw error;
    }
  }
}

export async function activityAllowance(tx: Prisma.TransactionClient, memberId: string, businessDate: Date, requested = 5) {
  const total = await tx.pointTransaction.aggregate({
    where: { memberId, businessDate, transactionType: { in: ["DAILY_VISIT", "STEP_ACTIVITY"] }, points: { gt: 0 } },
    _sum: { points: true },
  });
  // Deductions never reopen the allowance and cannot be used to farm rewards.
  return remainingActivityPoints(total._sum.points ?? 0, requested);
}
