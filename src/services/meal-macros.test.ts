import { it, expect } from "vitest";
import { macroTotals } from "./meal-macros";
import { prepareMeal, readable } from "./pt-pending";
it("scales portions and sums saved meals", () => {
  const data = prepareMeal("2 eggs, 250 ml milk", [])!;
  expect(macroTotals([readable(data.breakdown)])).toEqual({
    values: [20.6, 13.1, 19.1, 0],
    partial: false,
  });
});
it("flags missing foods and retains known macros", () => {
  expect(
    macroTotals(["unknown food (~100 g)", "Egg (~50 g)", "rice pending"]),
  ).toEqual({ values: [6.3, 0.6, 5.3, 0], partial: true });
});
it("uses stored estimates for unknown foods", () => {
  expect(macroTotals(["Drink (~50 ml) - P 1 g / C 2 g / F 0 g"])).toEqual({
    values: [1, 2, 0, null],
    partial: true,
  });
});

it("scales fibre and handles stored estimates", () => {
  expect(
    macroTotals([
      "Banana (~50 g)",
      "Drink (~50 ml) - P 1 g / C 2 g / F 0 g / Fibre 2 g",
    ]).values[3],
  ).toBe(3.3);
});
