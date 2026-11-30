import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDailyVisitStreakStatus } from "./points.service";

const database = vi.hoisted(() => ({ pointTransaction: {
  findFirst: vi.fn(), findMany: vi.fn(),
} }));
vi.mock("@/lib/database/prisma", () => ({ prisma: database }));

describe("attendance streak resets", () => {
  const now = new Date("2026-11-17T10:00:00Z");
  const resetAt = new Date("2026-11-17T09:00:00Z");
  beforeEach(() => { vi.clearAllMocks(); });

  it("excludes visits before the latest reset without changing attendance points", async () => {
    database.pointTransaction.findFirst.mockResolvedValue({ createdAt: resetAt });
    database.pointTransaction.findMany.mockResolvedValue([]);
    expect(await getDailyVisitStreakStatus("member", now)).toEqual({
      currentStreak: 0, streakExpiresAt: null, streakExpiresSoon: false,
    });
    expect(database.pointTransaction.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { memberId: "member", transactionType: "ADMIN_ADJUSTMENT", points: 0,
        referenceKey: { startsWith: "streak-reset:" }, createdAt: { lte: now } },
      orderBy: { createdAt: "desc" },
    }));
    expect(database.pointTransaction.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ createdAt: { gt: resetAt } }),
    }));
  });

  it("allows a fresh streak from visits after the reset", async () => {
    database.pointTransaction.findFirst.mockResolvedValue({ createdAt: resetAt });
    database.pointTransaction.findMany.mockResolvedValue([
      { businessDate: new Date("2026-11-17"), createdAt: new Date("2026-11-17T09:30:00Z") },
    ]);
    expect((await getDailyVisitStreakStatus("member", now)).currentStreak).toBe(1);
  });

  it("preserves the attendance calculation when there is no reset", async () => {
    database.pointTransaction.findFirst.mockResolvedValue(null);
    database.pointTransaction.findMany.mockResolvedValue([
      { businessDate: new Date("2026-11-17"), createdAt: new Date("2026-11-17T08:00:00Z") },
      { businessDate: new Date("2026-11-16"), createdAt: new Date("2026-11-16T08:00:00Z") },
    ]);
    expect((await getDailyVisitStreakStatus("member", now)).currentStreak).toBe(2);
    expect(database.pointTransaction.findMany.mock.calls[0][0].where).not.toHaveProperty("createdAt");
  });
});
