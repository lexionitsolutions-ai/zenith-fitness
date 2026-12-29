import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks=vi.hoisted(()=>({session:vi.fn(),streak:vi.fn(),steps:vi.fn()}));
vi.mock("@/lib/auth/session",()=>({getSession:mocks.session}));
vi.mock("@/services/points.service",()=>({getDailyVisitStreakStatus:mocks.streak}));
vi.mock("@/services/steps.service",()=>({getSteps:mocks.steps}));
vi.mock("@/services/calorie-log",()=>({calorieSnapshot:async()=>null}));
import {GET} from "./route";
describe("private widget snapshot",()=>{
 beforeEach(()=>{vi.resetAllMocks();mocks.session.mockResolvedValue({memberId:"member-a",role:"MEMBER"});mocks.streak.mockResolvedValue({currentStreak:12,streakExpiresAt:"2026-12-06T00:00:00Z"});mocks.steps.mockResolvedValue({steps:8240,businessDate:"2026-12-04",vacation:{location:"private"}});});
 it("rejects logged out accounts",async()=>{mocks.session.mockResolvedValue(null);expect((await GET()).status).toBe(401);expect(mocks.steps).not.toHaveBeenCalled();});
 it("rejects staff accounts",async()=>{mocks.session.mockResolvedValue({memberId:"member-a",role:"STAFF"});expect((await GET()).status).toBe(401);});
 it("returns only the authenticated member's metrics with no-store caching",async()=>{const r=await GET();const body=await r.json();expect(r.headers.get("Cache-Control")).toBe("private, no-store");expect(mocks.steps).toHaveBeenCalledWith("member-a");expect(body.data).toEqual({memberId:"member-a",streak:12,steps:8240,businessDate:"2026-12-04",streakExpiresAt:"2026-12-06T00:00:00Z",updatedAt:expect.any(String)});expect(body.data.vacation).toBeUndefined();});
});
