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
import { calorieSnapshot, loggingAccess, intake } from "./calorie-log";
it.each([
  "Suggested Starting Intake: 2,150 kcal/day.",
  "Suggested Initial Calorie Intake:\nApproximately 2150 kcal/day",
  "Suggested starting point:\n\n2150 kcal/day",
  "▪️ Initial Daily Calories: Approximately 2,150 kcal",
  "🎯 *Recommended Starting Target: 2150 kcal/day*",
  "Initial Nutrition Target: 2150 kcal",
])("assigns the daily intake from %s", (label) => {
  expect(intake("Estimated Maintenance: 2600 kcal/day\nDaily Calorie Target: 2100–2200 kcal\n" + label)).toBe(2150);
});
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
it("returns only rounded nutrient amounts and plan ranges for the widget", async () => {
  mocks.profile.mockResolvedValue({
    active: true,
    member: { admissionId: "ZF-1", ptPlans: [] },
  });
  mocks.plan.mockResolvedValue({
    plan: "DAILY MACRONUTRIENT TARGET\nProtein: 145-160 g\nCarbs: 235-250 g\nFat: 60-65 g\nFibre: 30-35 g",
  });
  mocks.log.mockResolvedValue({
    meals: [{ kcal: 155, breakdown: "Egg (~100 g)" }],
  });
  expect((await calorieSnapshot("member"))?.macroGrams).toEqual([
    "13/145-160",
    "1/235-250",
    "11/60-65",
    "0/30-35",
  ]);
});
