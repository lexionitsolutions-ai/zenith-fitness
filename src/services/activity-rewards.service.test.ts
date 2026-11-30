import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { activityAllowance, activityTransaction } from "./activity-rewards.service";

const db = vi.hoisted(() => ({ $transaction: vi.fn(), pointTransaction: { aggregate: vi.fn() } }));
vi.mock("@/lib/database/prisma", () => ({ prisma: db }));
beforeEach(() => vi.resetAllMocks());

describe("shared daily activity allowance", () => {
  it("retries serialization conflicts and unique races against the new committed balance", async () => {
    const conflict = (code: string) => new Prisma.PrismaClientKnownRequestError("conflict", { code, clientVersion: "test" });
    db.$transaction.mockRejectedValueOnce(conflict("P2034")).mockRejectedValueOnce(conflict("P2002")).mockResolvedValueOnce(4);
    expect(await activityTransaction(async () => 4)).toBe(4);
    expect(db.$transaction).toHaveBeenCalledTimes(3);
    expect(db.$transaction.mock.calls[0][1].isolationLevel).toBe("Serializable");
  });
  it("stops retrying and reports persistent conflicts", async () => {
    db.$transaction.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("conflict", { code: "P2034", clientVersion: "test" }));
    await expect(activityTransaction(async () => 4)).rejects.toMatchObject({ code: "P2034" });
    expect(db.$transaction).toHaveBeenCalledTimes(4);
  });
  it("counts only positive activity awards so deductions cannot reopen the cap", async () => {
    db.pointTransaction.aggregate.mockResolvedValue({ _sum: { points: 5 } });
    expect(await activityAllowance(db as unknown as Prisma.TransactionClient, "member", new Date("2026-11-29"), 3)).toBe(0);
    expect(db.pointTransaction.aggregate.mock.calls[0][0].where).toMatchObject({ points: { gt: 0 }, transactionType: { in: ["DAILY_VISIT", "STEP_ACTIVITY"] } });
  });
});
