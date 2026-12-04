import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ queue: vi.fn(), send: vi.fn(), verify: vi.fn() }));
vi.mock("@/services/membership-reminder.service", () => ({ queueMembershipExpiryReminders: mocks.queue }));
vi.mock("@/services/notification.service", () => ({ sendPendingNotifications: mocks.send, verifyPushConfiguration: mocks.verify }));
import { GET } from "./route";

describe("membership reminder cron", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", "test-cron-secret");
    mocks.queue.mockResolvedValue({ deliveryIds: ["today-reminder"], queued: 1 });
    mocks.send.mockResolvedValueOnce({ scanned: 1, sent: 1, failed: 0, skipped: 0 }).mockResolvedValue({ scanned: 0, sent: 0, failed: 0, skipped: 0 });
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.resetAllMocks(); });
  const request = (query = "", authorized = true) => new Request(`https://example.com/api/notifications/membership-reminders${query}`, { headers: authorized ? { authorization: "Bearer test-cron-secret" } : {} });
  it("rejects unauthenticated requests without querying members or sending pushes", async () => {
    expect((await GET(request("", false))).status).toBe(401);
    expect(mocks.queue).not.toHaveBeenCalled(); expect(mocks.send).not.toHaveBeenCalled();
  });
  it("fails closed when no scheduler secret is configured", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await GET(request())).status).toBe(401);
  });
  it("supports a dry run without queues, provider auth or messages", async () => {
    const response = await GET(request("?dryRun=1"));
    expect(response.status).toBe(200);
    expect(mocks.queue).toHaveBeenCalledWith(expect.any(Date), true);
    expect(mocks.verify).not.toHaveBeenCalled(); expect(mocks.send).not.toHaveBeenCalled();
    expect((await response.json()).data.deliveryIds).toBeUndefined();
  });
  it("drains only eligible reminders and does not expose device identifiers", async () => {
    const response = await GET(request());
    expect(mocks.verify).toHaveBeenCalledOnce();
    expect(mocks.send).toHaveBeenCalledWith(100, ["today-reminder"]);
    expect((await response.json()).data.delivery).toEqual({ sent: 1, failed: 0, skipped: 0 });
  });
});
