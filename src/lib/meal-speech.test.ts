import { it, expect } from "vitest";
import { spokenItems } from "./meal-speech";
import { prepareMeal } from "@/services/pt-pending";
import { intake } from "@/services/calorie-log";
it("splits Marathi lunch into five individual portions", () => {
  const items = spokenItems(
    "आज दुपारच्या जेवणात मी एक चपाती एक वाटी आमटी एक बाउल भात दोन केळी आणि पाच अंडी खाल्ली.",
  );
  const meal = items!.map((x) => x.quantity + " " + x.food).join(", ");
  expect(meal).toBe("1 chapati, 1 vati amti, 1 bowl rice, 2 banana, 5 egg");
  const result = prepareMeal(meal, []);
  expect(result?.breakdown.split("\n")).toHaveLength(5);
  expect(result?.breakdown).not.toContain("Pending");
  expect(result?.kcal).toBe(1116);
});
it("does not discard ambiguous text", () => {
  expect(spokenItems("एक चपाती आणि काहीतरी")).toBeNull();
});
it("uses intake, never maintenance", () => {
  expect(
    intake("Maintenance Calories: 2700 kcal\nTarget Calories: 2,150 kcal"),
  ).toBe(2150);
  expect(intake("Maintenance Calories: 2700 kcal")).toBe(0);
});
