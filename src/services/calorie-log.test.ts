import { vi, it, expect, beforeEach } from "vitest";
const mocks = vi.hoisted(() => ({
  profile: vi.fn(),
  plan: vi.fn(),
  log: vi.fn(),
}));
vi.mock("./diet-request", () => ({
  consultationProfile: mocks.profile,
  memberPlan: mocks.plan,
}));
vi.mock("@/lib/database/prisma", () => ({
  prisma: { ptPlan: { findFirst: mocks.log } },
}));
import { calorieSnapshot, loggingAccess } from "./calorie-log";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.plan.mockResolvedValue({ plan: "Target Calorie Intake: 2,150 kcal" });
});
it("blocks expired, inquiry and missing accounts", async () => {
  for (const profile of [
    null,
    { active: false },
    { active: true, member: { admissionId: "inquiry:demo" } },
  ]) {
    mocks.profile.mockResolvedValue(profile);
    expect(await calorieSnapshot("member")).toBeNull();
  }
  expect(mocks.log).not.toHaveBeenCalled();
});
it("keeps the private log separate from the PT assignment", async () => {
  const member = { admissionId: "ZF-1", ptPlans: [] };
  mocks.profile.mockResolvedValue({ active: true, member });
  expect(await loggingAccess("member")).toMatchObject({
    id: "member",
    pt: false,
  });
  mocks.profile.mockResolvedValue({
    active: true,
    member: { ...member, ptPlans: [{ id: "assigned" }] },
  });
  mocks.log.mockResolvedValue({
    targets: [{ kcal: 1800 }],
    meals: [{ kcal: 210, breakdown: "private meal text" }],
  });
  const snapshot = await calorieSnapshot("member");
  expect(mocks.log.mock.calls[0][0].where).toEqual({
    memberId: "member",
    id: "assigned",
    endedAt: null,
  });
  expect(snapshot).toMatchObject({ calories: 210, calorieTarget: 2150 });
  expect(JSON.stringify(snapshot)).not.toContain("private meal text");
});
