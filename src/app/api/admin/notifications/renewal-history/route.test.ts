import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), history: vi.fn() }));
vi.mock("@/lib/auth/authorize", () => ({ requireActiveRole: mocks.auth }));
vi.mock("@/services/renewal-reminder-history.service", () => ({ getRenewalReminderHistory: mocks.history }));
import { AppError } from "@/lib/errors";
import { GET } from "./route";
beforeEach(() => { vi.resetAllMocks(); mocks.auth.mockResolvedValue({ role: "ADMIN" }); mocks.history.mockResolvedValue({ rows: [], summary: [] }); });
describe("admin renewal reminder history", () => {
  it("rejects non-admins before reading member names or messages", async () => {
    mocks.auth.mockRejectedValue(new AppError("FORBIDDEN", "Administrator required", 403));
    expect((await GET(new Request("https://example.com/api/admin/notifications/renewal-history"))).status).toBe(403);
    expect(mocks.history).not.toHaveBeenCalled();
  });
  it("validates pagination before querying and trims member search", async () => {
    expect((await GET(new Request("https://example.com/api/admin/notifications/renewal-history?page=-1"))).status).toBe(400);
    expect(mocks.history).not.toHaveBeenCalled();
    expect((await GET(new Request("https://example.com/api/admin/notifications/renewal-history?search=%20ZF-673%20&page=2&days=3"))).status).toBe(200);
    expect(mocks.auth).toHaveBeenCalledWith(["ADMIN"]);
    expect(mocks.history).toHaveBeenCalledWith("ZF-673", 2, 3);
  });
});
