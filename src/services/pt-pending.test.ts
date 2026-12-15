import { it, expect, vi } from "vitest";
import {
  prepareMeal,
  pendingJob,
  processPending,
  readable,
} from "./pt-pending";
import { settleMeal } from "./pt-worker";
import { estimate } from "./pt-calories";
const db = vi.hoisted(() => ({
  ptMeal: { findFirst: vi.fn(), updateMany: vi.fn() },
}));
vi.mock("@/lib/database/prisma", () => ({ prisma: db }));
vi.mock("./pt-custom", () => ({ customFoods: async () => [] }));
vi.mock("./pt-gemini", () => ({ available: () => true }));
vi.mock("./pt-calories", () => ({ estimate: vi.fn() }));
const adult = new Date("1990-01-01");
it("saves the three screenshot items without requiring AI", () => {
  const meal = prepareMeal(
    "1 can Sprite, 250 ml Beetroot Juice, 1 plate Onion Rings",
    [],
  )!;
  expect(meal.kcal).toBe(1155);
  expect(pendingJob(meal.breakdown)).toBeNull();
  expect(meal.breakdown).toContain("Sprite (~330 ml)");
});
it("retains partial totals, isolates failed batches and finalizes in original order", async () => {
  let meal = prepareMeal("1 chapati, 1 abcdef, 1 xyzxyz", [])!;
  expect(meal.kcal).toBe(105);
  expect(readable(meal.breakdown)).toContain("1 abcdef · Pending");
  vi.mocked(estimate)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce([{ food: "Second", kcal: 13 }])
    .mockResolvedValueOnce([{ food: "First", kcal: 25 }]);
  for (const total of [105, 105, 118, 143]) {
    meal = await processPending(pendingJob(meal.breakdown)!, [], adult);
    expect(meal.kcal).toBe(total);
  }
  expect(pendingJob(meal.breakdown)).toBeNull();
  expect(meal.breakdown).toMatch(/Chapati.*\nFirst.*\nSecond/);
});
it("rejects a stale completion after the member edits the meal", async () => {
  const description = "1 xyzabc";
  let current = prepareMeal(description, [])!;
  db.ptMeal.findFirst.mockResolvedValue({
    ...current,
    description,
    plan: { member: { birthDate: adult } },
  });
  db.ptMeal.updateMany.mockImplementation(({ where, data }) => {
    if (current.breakdown !== where.breakdown) return { count: 0 };
    current = data;
    return { count: 1 };
  });
  vi.mocked(estimate).mockImplementationOnce(async () => {
    current = prepareMeal("1 chapati", [])!;
    return [{ food: "Stale", kcal: 99 }];
  });
  await settleMeal("meal", "plan");
  expect(current.kcal).toBe(105);
  expect(db.ptMeal.updateMany).toHaveBeenCalledTimes(2);
});
