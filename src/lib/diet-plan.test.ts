import { it, expect } from "vitest";
import { parsePlan, planError } from "./diet-plan";
import { dietDocument } from "./diet-pdf";
export const example = `*Client ID:* ZF-77
*Current Weight:* 85 kg
*Target Weight:* 74 kg
*3️⃣ CALORIE CALCULATION*
▪️ Estimated Maintenance Calories: 2,550–2,800 kcal/day
🎯 *Starting Calorie Target: Approximately 2,250 kcal/day*
*4️⃣ DAILY MACRONUTRIENT TARGET*
🥩 Protein: 140 g
🍚 Carbohydrates: 270 g
🥑 Healthy Fats: 68 g
🥗 Dietary Fibre: 30–38 g
*5️⃣ FULL-DAY DIET PLAN WITH TIMINGS*
🍳 *09:00 AM – BREAKFAST*
▪️ Poha – 60 g
Calories: 590 kcal
Protein: 32 g
*Healthy Alternatives:*
▪️ Chilla
🍎 *10:30–11:00 AM – OPTIONAL MID-MORNING MEAL*
▪️ One guava
💪 *POST-WORKOUT MEAL*
▪️ Toned milk
Alternative: Curd
*DAILY NUTRITION SUMMARY*
Total Calories: Approximately 2,290 kcal
*6️⃣ FOOD OPTIONS / EXCHANGE LIST*
*Option 1 – High-Protein Poha*
▪️ Only in the full plan
*DISCLAIMER*
Read the full plan.`;
it("keeps the starting target distinct from maintenance and meal totals", () => {
  const p = parsePlan(example);
  expect(p).toMatchObject({
    target: "2,250 kcal",
    current: "85 kg",
    weight: "74 kg",
    maintenance: "2,550–2,800 kcal",
  });
  expect(p.macros.map((r) => r[1])).toEqual([
    "140 g",
    "270 g",
    "68 g",
    "30–38 g",
  ]);
  expect(p.meals).toHaveLength(3);
  expect(p.meals[0]).toMatchObject({
    main: ["Poha – 60 g"],
    energy: "590 kcal",
    protein: "32 g",
    alternatives: ["Chilla"],
  });
  expect(p.meals[1].time).toBe("10:30–11:00 AM");
  expect(p.meals[2].alternatives).toEqual(["Curd"]);
  expect(JSON.stringify(p.sections)).toContain("Only in the full plan");
  const doc = JSON.stringify(dietDocument(p, "logo"));
  expect(doc).not.toContain("Only in the full plan");
  expect(doc).toContain("2,250 kcal/day");
  expect(doc).toContain("Chilla");
});
it("rejects a mismatched client or incomplete plan", () => {
  expect(planError(parsePlan(example), "ZF-77")).toBe("");
  expect(planError(parsePlan(example), "ZF-78")).toContain("Client ID");
  expect(
    planError(parsePlan(example.replace("140 g", "")), "ZF-77"),
  ).toBeTruthy();
});
