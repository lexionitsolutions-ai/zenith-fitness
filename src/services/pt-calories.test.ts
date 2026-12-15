import { it, expect, vi, afterEach } from "vitest";
import { localMeal, estimate } from "./pt-calories";
import { status, today } from "../app/diet-logging/dates";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("handles Indian portions and mixed languages", () => {
  expect(
    localMeal("2 chapati 1 wati bhaji ani half bowl rice, 1 spoon ghee")?.map(
      (i) => i.kcal,
    ),
  ).toEqual([210, 150, 130, 45]);
  expect(localMeal("१ वाटी पोहे आणि १ कप चहा")?.length).toBe(2);
  expect(localMeal("100gm paneer and 250ml milk")?.map((i) => i.kcal)).toEqual([
    265, 155,
  ]);
});
it("never silently skips unknown items", async () => {
  vi.stubEnv("PT_GEMINI_PROJECT_ID", "");
  expect(await estimate("2 roti, curry")).toBeNull();
  expect(localMeal("0 eggs")).toBeNull();
});
it("uses IST and distinguishes empty and incomplete days", () => {
  vi.useFakeTimers().setSystemTime(new Date("2026-12-13T18:30:00Z"));
  expect(today()).toBe("2026-12-14");
  expect(status(0, 100, false)).toBe("No meals");
  expect(status(0, 100, false, true)).toBe("Within target");
  expect(status(100, 100, false)).toBe("Within target");
  expect(status(90, 100, true)).toBe("In progress");
  expect(status(101, 100, true)).toBe("Over target");
});

it("resolves mixed meal rows with watti, bowl, grams and counts locally", async () => {
  const network = vi.fn();
  vi.stubGlobal("fetch", network);
  const meal = await estimate("1 watti dal, 1 bowl Rice, 100 grams rice, 1 chapati", [], new Date("1990-01-01"));
  expect(meal?.map(item => item.kcal)).toEqual([158, 260, 130, 105]);
  expect(network).not.toHaveBeenCalled();
});
