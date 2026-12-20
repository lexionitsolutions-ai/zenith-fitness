import { generateKeyPairSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ announcement: vi.fn(), lock: vi.fn(), pending: vi.fn(), devices: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/database/prisma", () => ({ prisma: { $transaction: async (run: (tx: unknown) => unknown) => run({ announcement: { findUnique: db.announcement }, $queryRaw: db.lock, notificationDelivery: { findMany: db.pending, update: db.update }, pushDevice: { findMany: db.devices } }) } }));
import { sendPendingNotifications } from "./notification.service";

const privateKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
describe("notification sender", () => {
  beforeEach(() => {
    vi.stubEnv("FIREBASE_PROJECT_ID", "test-project"); vi.stubEnv("FIREBASE_CLIENT_EMAIL", "test@example.com"); vi.stubEnv("FIREBASE_PRIVATE_KEY", privateKey);
    vi.stubGlobal("fetch", vi.fn(async (url: string) => Response.json(url.includes("oauth2") ? { access_token: "validation-access-token", expires_in: 3600 } : { name: "sent-message" })));
    db.lock.mockResolvedValue([{ locked: true }]);
    db.pending.mockResolvedValue([{ id: "delivery", userId: "user", pushDeviceId: "phone", title: "Reminder", body: "Expires soon", data: null }]);
    db.devices.mockResolvedValue([{ id: "phone", token: "device-token", userId: "user", user: { isActive: true, member: null } }]);
    db.update.mockResolvedValue({});
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); });
  it.each([[false, null], [true, new Date(1)]] as const)("skips disabled or expired posts (active %s)", async (isActive, endsAt) => {
    db.pending.mockResolvedValue([{ id: "old", userId: "user", pushDeviceId: "phone", data: { type: "ANNOUNCEMENT", announcementId: "post" } }]);
    db.announcement.mockResolvedValue({ isActive, startsAt: new Date(0), endsAt });
    expect((await sendPendingNotifications()).skipped).toBe(1);
    expect(db.update).toHaveBeenCalledWith({ where: { id: "old" }, data: { status: "SKIPPED", errorCode: "ANNOUNCEMENT_INACTIVE" } });
  });
  it("does not select messages when another sender owns the lock", async () => {
    db.lock.mockResolvedValue([{ locked: false }]);
    expect((await sendPendingNotifications()).scanned).toBe(0);
    expect(db.pending).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
  });
  it("prevents a reassigned device from receiving its previous account's message", async () => {
    db.devices.mockResolvedValue([{ id: "phone", token: "device-token", userId: "other-user", user: { isActive: true } }]);
    expect((await sendPendingNotifications()).skipped).toBe(1);
    expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "SKIPPED", errorCode: "DEVICE_INACTIVE" } }));
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("fcm.googleapis.com"))).toBe(false);
  });
  it("skips an expiry reminder when no active membership still requires it", async () => {
    db.pending.mockResolvedValue([{ id: "delivery", userId: "user", pushDeviceId: "phone", title: "Reminder", data: { type: "MEMBERSHIP_EXPIRY", endDate: "2026-12-09", daysBeforeExpiry: 5 } }]);
    expect((await sendPendingNotifications()).skipped).toBe(1);
    expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "SKIPPED", errorCode: "REMINDER_NO_LONGER_DUE" } }));
  });
  it("limits a reminder send to its explicit delivery IDs and records provider success", async () => {
    expect(await sendPendingNotifications(100, ["delivery"])).toEqual({ scanned: 1, sent: 1, failed: 0, skipped: 0 });
    expect(db.pending).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: { in: ["delivery"] } }) }));
    expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "SENT", providerMessageId: "sent-message" }) }));
  });
});
