import { describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const mocks = vi.hoisted(() => ({ save: vi.fn(), queue: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => ({ role: "ADMIN", userId: "admin" }) }));
vi.mock("@/lib/database/prisma", () => ({ prisma: { announcement: { create: mocks.save, upsert: mocks.save } } }));
vi.mock("@/services/notification.service", () => ({ queueAnnouncementNotification: mocks.queue, sendPendingNotifications: vi.fn() }));

const hours = "📅 Sunday:✅Gym is Open in Morning and Evening: 🌅 6:30 AM – 10:00 AM — OPEN 🟢 🌙 5:00 PM – 9:00 PM — OPEN 🟢";
function post(title: string, message?: string, startsAt = "2099-12-13T06:30") {
  return POST(new Request("http://localhost/api/admin/announcements", {
    method: "POST", body: JSON.stringify({ title, message, startsAt }),
  }));
}

describe("announcement publishing", () => {
  it.each([[hours, undefined], ["Sunday hours", hours]])("preserves the schedule in %s", async (title, message) => {
    mocks.save.mockImplementationOnce(({ create, data }) => create ?? data);
    const response = await post(title!, message);
    expect(response.status).toBe(200);
    expect((await response.json()).data[message ? "message" : "title"]).toBe(hours);
  });

  it("explains the title limit", async () => {
    const response = await post("x".repeat(161));
    expect(response.status).toBe(400);
    expect((await response.json()).error.message).toContain("title");
  });

  it("distinguishes a saved post from a push failure", async () => {
    mocks.save.mockImplementationOnce(({ create, data }) => create ?? data);
    mocks.queue.mockRejectedValueOnce(new Error("offline"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = await post("Sunday hours", hours, "2020-01-01T00:00");
      expect((await response.json()).data.notifications.notificationError).toBe(true);
    } finally {
      log.mockRestore();
    }
  });
});
