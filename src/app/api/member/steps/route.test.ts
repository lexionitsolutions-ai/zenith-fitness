import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST, PATCH } from "./route";
import { getSession } from "@/lib/auth/session";
import { syncSteps, setVacation } from "@/services/steps.service";

vi.mock("@/lib/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/services/steps.service", () => ({ getSteps: vi.fn(async () => ({})), syncSteps: vi.fn(async () => ({})), setVacation: vi.fn(async () => ({})) }));
const memberId = "00000000-0000-4000-8000-000000000001";
const request = (body: unknown) => new Request("https://zenith.example/api/member/steps", { method: "POST", body: JSON.stringify(body) });
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getSession).mockResolvedValue({ userId: "user", memberId, role: "MEMBER" });
});
describe("member step API", () => {
  it("requires a member session for every method", async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect((await POST(request({}))).status).toBe(401);
    expect((await PATCH(request({}))).status).toBe(401);
    expect(syncSteps).not.toHaveBeenCalled();
  });
  it("rejects another member's native sync after an account switch", async () => {
    expect((await POST(request({ memberId: "00000000-0000-4000-8000-000000000002", readings: [{ businessDate: "2026-11-29", steps: 15555 }] }))).status).toBe(409);
    expect(syncSteps).not.toHaveBeenCalled();
  });
  it("validates readings and uses the authenticated member", async () => {
    const readings = [{ businessDate: "2026-11-29", steps: 8000 }];
    expect((await POST(request({ memberId, readings }))).status).toBe(200);
    expect(syncSteps).toHaveBeenCalledWith(memberId, readings);
    expect((await POST(request({ memberId, readings: [{ businessDate: "2026-11-29", steps: -1 }] }))).status).toBe(400);
  });
  it("requires a destination when enabling vacation and only permits expected fields", async () => {
    expect((await PATCH(request({ active: true, location: "Goa" }))).status).toBe(200);
    expect(setVacation).toHaveBeenCalledWith(memberId, true, "Goa");
    expect((await PATCH(request({ active: true, location: "Goa", startedAt: "yesterday" }))).status).toBe(400);
  });
});
