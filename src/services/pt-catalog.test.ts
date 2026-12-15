import { it, expect } from "vitest";
import { base, localMeal, names, resolveFood, catalogWith } from "./pt-library";
import { suggestions } from "./pt-search";
it("gives every catalog term exactly one owner and the same saved serving", () => {
  const seen = new Set<string>();
  const conflicts: string[] = [];
  for (const row of base) {
    for (const n of names(row)) {
      const saved = localMeal("1 " + n);
      if (
        seen.has(n) ||
        n.includes("??") ||
        resolveFood(n, []) !== row ||
        saved?.length !== 1 ||
        saved[0].kcal !== Math.round((row.serving * row.kcal) / 100)
      )
        conflicts.push(n);
      seen.add(n);
    }
  }
  expect(conflicts).toEqual([]);
});
it("separates dry ingredients, cooked dishes and regional preparations", () => {
  expect(resolveFood("poha", [])?.name).toBe("Poha");
  expect(resolveFood("dry poha", [])?.name).toBe("Rice flakes (dry)");
  expect(resolveFood("कोथिंबीर वडी", [])?.name).toBe("Kothimbir Vadi");
  expect(
    localMeal("1 katori dal makhani, 1 katori restaurant dal makhani")?.map(
      (x) => x.kcal,
    ),
  ).toEqual([162, 213]);
  expect(localMeal("1 dal tadka (light tempering)")?.[0].kcal).toBe(174);
});
it("shows only one custom override and keeps its built-in aliases", () => {
  const custom = [
    {
      name: "Chapati",
      aliases: ["rotli"],
      serving: 30,
      kcal: 250,
      source: "Kitchen",
      liquid: false,
    },
  ];
  expect(catalogWith(custom).length).toBe(base.length);
  const options = suggestions("2 rot", 5, custom).filter(
    (x) => x.row.name === "Chapati",
  );
  expect(options.length).toBe(1);
  expect(options[0].kcal).toBe(localMeal("2 roti", custom)?.[0].kcal);
});
