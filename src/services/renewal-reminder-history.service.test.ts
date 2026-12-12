import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ users: vi.fn(), query: vi.fn(), deliveries: vi.fn(), devices: vi.fn() }));
vi.mock("@/lib/database/prisma", () => ({ prisma: { user: { findMany: db.users }, $queryRaw: db.query, notificationDelivery: { findMany: db.deliveries }, pushDevice: { findMany: db.devices } } }));
import { getRenewalReminderHistory } from "./renewal-reminder-history.service";

beforeEach(() => { vi.resetAllMocks(); });
describe("renewal reminder history", () => {
  it("keeps renewal cycles separate and preserves mixed device outcomes and exact messages", async () => {
    db.query.mockResolvedValueOnce([
      { userId: "member", name: "Member", admissionId: "ZF-1", expiryDate: "2026-12-06" },
      { userId: "member", name: "Member", admissionId: "ZF-1", expiryDate: "2027-01-06" },
    ]).mockResolvedValueOnce([{ days: "1", sent: 1, members: 1, failed: 1, pending: 0, skipped: 0 }]).mockResolvedValueOnce([{ total: 2 }]);
    const base = { userId: "member", title: "Membership reminder", createdAt: new Date("2026-12-05T04:17:00Z"), errorMessage: null };
    db.deliveries.mockResolvedValue([
      { ...base, id: "accepted", pushDeviceId: "iphone", status: "SENT", body: "Exact reminder text", data: { endDate: "2026-12-06", daysBeforeExpiry: 1 }, sentAt: new Date("2026-12-05T04:17:00Z") },
      { ...base, id: "failed", pushDeviceId: "android", status: "FAILED", body: "Exact reminder text", data: { endDate: "2026-12-06", daysBeforeExpiry: 1 }, sentAt: null, errorMessage: "NotRegistered" },
      { ...base, id: "later", pushDeviceId: null, status: "PENDING", body: "Next cycle", data: { endDate: "2027-01-06", daysBeforeExpiry: 5 }, sentAt: null },
    ]);
    db.devices.mockResolvedValue([{ id: "iphone", platform: "IOS" }, { id: "android", platform: "ANDROID" }]);
    db.users.mockResolvedValue([{ id: "member", member: { managementMemberId: "linked", memberships: [
      { startDate: new Date("2026-11-06"), endDate: new Date("2026-12-06"), category: "Gym", managementMembershipId: "1" },
      { startDate: new Date("2026-12-07"), endDate: new Date("2027-01-06"), category: "gym", managementMembershipId: "2" },
      { startDate: new Date("2027-01-07"), endDate: new Date("2027-02-06"), category: "PT", managementMembershipId: "3" },
      { startDate: new Date("2027-01-07"), endDate: new Date("2027-02-06"), category: "Gym", managementMembershipId: null },
    ] } }]);
    const result = await getRenewalReminderHistory();
    expect(result.rows.map(row => row.renewed)).toEqual([true, false]);
    expect(result.total).toBe(2);
    expect(result.rows[0].deliveries.map(row => row.id)).toEqual(["accepted", "failed"]);
    expect(result.rows[0].deliveries[0]).toMatchObject({ message: "Exact reminder text", status: "SENT", platform: "IOS", sentAt: "2026-12-05T04:17:00.000Z" });
    expect(result.rows[0].deliveries[1]).toMatchObject({ status: "FAILED", error: "NotRegistered", sentAt: null });
    expect(result.rows[1].deliveries).toHaveLength(1);
    expect(result.rows[1].deliveries[0]).toMatchObject({ days: 5, platform: null, status: "PENDING" });
    expect(db.devices).toHaveBeenCalledWith(expect.objectContaining({ select: { id: true, platform: true } }));
  });
  it("returns an empty page without fetching unrelated devices or deliveries", async () => {
    db.query.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ total: 0 }]);
    expect(await getRenewalReminderHistory("missing", 1)).toEqual({ rows: [], summary: [], page: 1, pageSize: 20, total: 0 });
    expect(db.deliveries).not.toHaveBeenCalled(); expect(db.devices).not.toHaveBeenCalled();
  });
});
