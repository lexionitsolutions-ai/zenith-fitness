import { beforeEach, describe, expect, it, vi } from "vitest";
import { syncSteps, setVacation } from "./steps.service";
import { awardDailyVisit, getDailyVisitStreakStatus } from "./points.service";

const db = vi.hoisted(() => ({
  member: { findUnique: vi.fn() },
  memberVacation: { findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  memberStepDay: { findUnique: vi.fn(), upsert: vi.fn() },
  pointTransaction: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), aggregate: vi.fn(), create: vi.fn(), update: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/lib/database/prisma", () => ({ prisma: db }));

type Ledger = { memberId: string; points: number; transactionType: string; referenceKey: string; businessDate: Date; createdAt: Date };
const memberId = "00000000-0000-4000-8000-000000000001";
const sunday = new Date("2026-11-29T12:00:00Z");
let ledger: Ledger[];
let days: Map<string, { steps: number; updatedAt: Date }>;

beforeEach(() => {
  vi.resetAllMocks();
  ledger = []; days = new Map();
  db.$transaction.mockImplementation(async fn => fn(db));
  db.member.findUnique.mockResolvedValue({ id: memberId, admissionId: "ZF-1", fullName: "Member", qrCodeActive: true,
    memberships: [{ startDate: new Date("2026-11-01"), endDate: new Date("2026-12-31") }] });
  db.memberVacation.findFirst.mockResolvedValue(null);
  db.pointTransaction.findFirst.mockResolvedValue(null);
  db.memberStepDay.findUnique.mockImplementation(async ({ where }) => days.get(where.memberId_businessDate.businessDate.toISOString()) ?? null);
  db.memberStepDay.upsert.mockImplementation(async ({ where, create, update }) => {
    const key = where.memberId_businessDate.businessDate.toISOString();
    const day = { steps: days.has(key) ? update.steps : create.steps, updatedAt: sunday };
    days.set(key, day); return day;
  });
  db.pointTransaction.findUnique.mockImplementation(async ({ where }) => ledger.find(row => row.referenceKey === where.referenceKey) ?? null);
  db.pointTransaction.findMany.mockImplementation(async ({ where }) => ledger.filter(row =>
    where.businessDate instanceof Date ? +row.businessDate === +where.businessDate : +row.businessDate <= +where.businessDate.lte
  ).sort((a, b) => +b.businessDate - +a.businessDate));
  db.pointTransaction.aggregate.mockImplementation(async ({ where }) => ({ _sum: { points: ledger.filter(row => +row.businessDate === +where.businessDate && row.points > 0).reduce((sum, row) => sum + row.points, 0) } }));
  db.pointTransaction.create.mockImplementation(async ({ data }) => { const row = { createdAt: sunday, ...data }; ledger.push(row); return row; });
  db.pointTransaction.update.mockImplementation(async ({ where, data }) => {
    const row = ledger.find(row => row.referenceKey === where.referenceKey)!;
    row.points += data.points.increment; return row;
  });
});

const sync = (steps: number, businessDate = "2026-11-29", now = sunday) => syncSteps(memberId, [{ businessDate, steps }], now);
const total = () => ledger.reduce((sum, row) => sum + row.points, 0);

describe("automatic daily step rewards", () => {
  it("awards only incremental points at every exact threshold and preserves the streak at 8,000", async () => {
    expect((await sync(7999)).streakPreserved).toBe(false);
    for (const [steps, points] of [[8000, 1], [10000, 2], [12000, 3], [14000, 4], [15554, 4], [15555, 5], [20000, 5]]) {
      const result = await sync(steps);
      expect(result.stepPoints).toBe(points); expect(result.streakPreserved).toBe(true);
    }
    expect(ledger).toHaveLength(1); expect(total()).toBe(5);
    expect((await getDailyVisitStreakStatus(memberId, sunday)).currentStreak).toBe(1);
    expect(db.pointTransaction.findMany.mock.calls.at(-1)![0].where.transactionType.in).toContain("STEP_ACTIVITY");
  });

  it("blocks scans during vacation and allows a fresh scan after switching off", async () => {
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(sunday);
    try {
      db.memberVacation.findFirst.mockResolvedValueOnce({ id: "vacation" });
      await expect(awardDailyVisit("qr", "staff")).rejects.toMatchObject({ code: "VACATION_ACTIVE" });
      expect(db.memberVacation.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: { memberId, endedAt: null },
      }));
      expect(ledger).toHaveLength(0);
      await setVacation(memberId, false, "", sunday);
      expect((await awardDailyVisit("qr", "staff")).transaction?.points).toBe(5);
    } finally { vi.useRealTimers(); }
  });

  it("gives four scan points after 8,000 steps and prevents later milestones adding more", async () => {
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(sunday);
    try {
      await sync(8000);
      const scan = await awardDailyVisit("qr", "staff");
      expect(scan.transaction?.points).toBe(4);
      await sync(15555); await sync(15555); await sync(8000);
      expect(total()).toBe(5);
      expect((await awardDailyVisit("qr", "staff")).alreadyAwarded).toBe(true);
      expect(ledger).toHaveLength(2);
    } finally { vi.useRealTimers(); }
  });

  it("retains scan attendance at zero points if steps already earned five", async () => {
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(sunday);
    try {
      await sync(15555);
      expect((await awardDailyVisit("qr", "staff")).transaction?.points).toBe(0);
      expect(total()).toBe(5); expect(ledger.some(row => row.transactionType === "DAILY_VISIT")).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it("doesn't add points for steps after a five-point scan", async () => {
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(sunday);
    try {
      await awardDailyVisit("qr", "staff");
      expect((await sync(15555)).stepPoints).toBe(0);
      expect(total()).toBe(5);
    } finally { vi.useRealTimers(); }
  });

  it("counts weekdays without issuing points or preserving a streak", async () => {
    const result = await sync(15555, "2026-11-30", new Date("2026-11-30T12:00:00Z"));
    expect(result.steps).toBe(15555); expect(result.eligible).toBe(false);
    expect(result.streakPreserved).toBe(false); expect(ledger).toHaveLength(0);
  });

  it("rewards weekday vacation steps and retains the destination for sharing", async () => {
    db.memberVacation.findFirst.mockResolvedValue({ location: "Goa", startedAt: new Date("2026-11-29T12:00:00Z"), endedAt: null });
    const result = await sync(12000, "2026-11-30", new Date("2026-11-30T12:00:00Z"));
    expect(result).toMatchObject({ eligible: true, stepPoints: 3, streakPreserved: true, location: "Goa" });
    expect(ledger[0]).toMatchObject({ description: "Vacation steps: Goa" });
  });

  it("does not add repeated or different-phone totals together", async () => {
    await sync(10000); await sync(8000); await sync(12000); await sync(12000);
    expect((await sync(10000)).steps).toBe(12000); expect(total()).toBe(3);
  });

  it("accepts offline Sunday totals without giving a stale day a new streak window", async () => {
    await sync(10000, "2026-11-29", new Date("2026-12-01T12:00:00Z"));
    expect(total()).toBe(2);
    expect(ledger[0].createdAt.toISOString()).toBe("2026-11-29T18:29:59.999Z");
    expect((await getDailyVisitStreakStatus(memberId, new Date("2026-12-01T12:30:00Z"))).currentStreak).toBe(0);
  });

  it.each(["2026-11-30", "2026-11-22", "2026-02-30", "invalid"])("rejects future, old or invalid activity dates: %s", async date => {
    await expect(sync(15555, date)).rejects.toMatchObject({ code: "INVALID_STEPS" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it.each([-1, 1.5, 150001, NaN])("rejects invalid totals %s", async steps => {
    await expect(sync(steps)).rejects.toMatchObject({ code: "INVALID_STEPS" });
  });

  it("keeps counting for expired memberships without rewarding points", async () => {
    db.member.findUnique.mockResolvedValue({ id: memberId, qrCodeActive: true, memberships: [{ startDate: new Date("2026-10-01"), endDate: new Date("2026-10-31") }] });
    expect((await sync(15555)).steps).toBe(15555); expect(total()).toBe(0);
  });

  it("requires a destination and persists vacation changes as periods", async () => {
    await expect(setVacation(memberId, true, "  ", sunday)).rejects.toMatchObject({ code: "DESTINATION_REQUIRED" });
    await setVacation(memberId, true, " Goa ", sunday);
    expect(db.memberVacation.create).toHaveBeenCalledWith({ data: { memberId, location: "Goa", startedAt: sunday } });
    await setVacation(memberId, false, "", sunday);
    expect(db.memberVacation.updateMany).toHaveBeenCalledWith({ where: { memberId, endedAt: null }, data: { endedAt: sunday } });
    expect(db.memberVacation.create).toHaveBeenCalledTimes(1);
  });
});
