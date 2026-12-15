import { it, expect } from "vitest";
import { suggestions } from "./pt-search";
import { base, localMeal } from "./pt-library";
const search = (s: string) => suggestions(s, s.length);
it("waits for food text and retains entered quantities", () => {
  for (const s of ["2", "2 ", "2 bowl ", "250ml", "2 roti, 1"])
    expect(search(s)).toEqual([]);
  expect(search("2 cha")[0]).toMatchObject({ value: "2 Chapati", kcal: 210 });
  expect(search("2 chapti")[0].value).toBe("2 Chapati");
  expect(search("250ml co")[0].value).toBe("250ml Coke");
  expect(localMeal("2 Chappati, 250ml Coke")?.map((i) => i.kcal)).toEqual([
    210, 110,
  ]);
});
it("retains adjacent foods and matches saved calories", () => {
  const s = "1 egg, 2 cha, 1 bowl rice";
  const r = suggestions(s, 12)[0];
  expect(r.value).toBe("1 egg, 2 Chapati, 1 bowl rice");
  expect(localMeal(r.value)?.[1].kcal).toBe(r.kcal);
  expect(search("1 bowl ri")[0].kcal).toBe(260);
  expect(search("1 bowl oa")[0].kcal).toBe(266);
});
it("round trips all catalog names", () => {
  const failures = base.filter(
    (r) => localMeal("100 g " + r.name)?.[0].kcal !== Math.round(r.kcal),
  );
  expect(failures.map((r) => r.name).slice(0, 10)).toEqual([]);
});

it("keeps exact matches relevant and corrects a misspelling only on selection", () => {
  expect(search("250ml coke").map((r) => r.row.name)).toEqual(["Coke"]);
  expect(search("2 chpati")[0].value).toBe("2 Chapati");
  expect(localMeal("2 chpati")).toBeNull();
});
it("applies custom servings to built-in aliases as well as saved names", () => {
  const rows = [
    {
      name: "Chapati",
      aliases: ["rotli"],
      kcal: 250,
      serving: 40,
      source: "Kitchen",
      liquid: false,
    },
  ];
  expect(suggestions("2 roti", 6, rows)[0].kcal).toBe(200);
  expect(localMeal("2 roti, 2 rotli", rows)?.map((r) => r.kcal)).toEqual([
    200, 200,
  ]);
});
