import { it, expect } from "vitest";
import { parsePlan, planError, preparePlan } from "./diet-plan";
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
it("accepts matching names and corrects the pasted ID for display and storage", () => {
  const prepared = preparePlan(
    "• *Client Name:* Priya   Shah\n" + example,
    "ZF-78",
  );
  expect(planError(prepared.plan, " PRIYA shah ")).toBe("");
  expect(prepared.plan.id).toBe("ZF-78");
  expect(prepared.text).not.toContain("ZF-77");
});
it("requires a matching full name even when the ID matches", () => {
  expect(planError(parsePlan(example), "Priya Shah")).toContain("name");
  expect(
    planError(parsePlan("Member Name: Priya Rao\n" + example), "Priya Shah"),
  ).toContain("name");
});
it("formats free text without targets, weights, ID or timed meals", () => {
  const p = parsePlan("Name: Priya Shah\nMorning: Poha");
  expect(planError(p, "Priya Shah")).toBe("");
  expect(JSON.stringify(dietDocument(p, "logo"))).toContain("Morning: Poha");
});
it("separates optional meals from daily totals and reads alternate labels", () => {
  const p = parsePlan(`• Desired Weight: 65 kg
• Duration: 12 Weeks
• Initial Daily Calorie Target: Approximately 2,600 kcal
⏰ *MID-MORNING OPTION*
If hungry, shift fruit from breakfast.
⏰ *PRE-WORKOUT MEAL – 45–90 MINUTES BEFORE WORKOUT*
• Banana
⏰ *EVENING SNACK – OPTIONAL*
• Chana
📊 *APPROXIMATE DAILY TOTAL*
• Calories: 2,500–2,650 kcal`);
  expect(p).toMatchObject({
    weight: "65 kg",
    duration: "12 Weeks",
    target: "2,600 kcal",
  });
  expect(p.meals.map((m) => m.main)).toEqual([[], ["Banana"], ["Chana"]]);
});
it("keeps the adjusted schedule separate from habits, water and weekly menus", () => {
  const plan = parsePlan(`CURRENT EATING HABITS
Breakfast - 10:10 AM
Coffee
5 FULL-DAY DIET PLAN WITH TIMINGS
7:30 AM - WAKE-UP DRINK
* Plain water
10:10 AM - BREAKFAST
Recommended Meal:
* Poha - 70 g dry
* Cooking oil - 1 teaspoon
Approx. Calories: 700 kcal
Healthy Alternatives:
Option 1:
* Eggs
* Curd
DAILY NUTRITION SUMMARY
PORTION ADJUSTMENT FOR THE INITIAL 2,300 KCAL TARGET
* Breakfast poha - Reduce from 70 g to 60 g dry weight.
* Total cooking oil - Reduce from 5 teaspoons to 4 teaspoons across the day.
* Breakfast - Approximately 665 kcal
6 FOOD OPTIONS / EXCHANGE LIST
Breakfast - Monday
* Toast
8:00-9:30 AM - 500 ml`);
  expect(plan.meals).toHaveLength(2);
  expect(plan.meals[1]).toMatchObject({
    adjusted: true,
    main: ["Poha - 60 g dry"],
    energy: "665 kcal",
    alternatives: ["Option 1: Eggs, Curd"],
  });
  expect(plan.guidance).toContain(
    "Total cooking oil: 4 teaspoons across the day.",
  );
  expect(JSON.stringify(plan.sections)).toContain("Toast");
  expect(JSON.stringify(dietDocument(plan, "logo"))).not.toContain("Monday");
});
