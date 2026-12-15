import { prisma } from "@/lib/database/prisma";
import { portions, parsePortion, resolveFood, type Food } from "./pt-library";

// Suggestions use the bundled snapshot plus admin edits. At save time read the
// relevant catalog rows too, without fetching thousands of foods per meal.
export async function customFoods(input?: string) {
  const wanted = input
    ? portions(input).flatMap(({ part }) => {
        const food = resolveFood(parsePortion(part).food, []);
        return food ? [food.name] : [];
      })
    : [];
  const rows = await prisma.$queryRaw<
    (Food & { catalog: Pick<Food, "cup" | "measures"> | null })[]
  >`
 SELECT "name","aliases","kcal","serving","liquid","source","catalog" FROM zenith_app."PtFood"
 WHERE "catalog" IS NULL OR "name"=ANY(${wanted}::text[]) ORDER BY "name"`;
  return rows.map(({ catalog, ...row }) => ({ ...row, ...catalog }));
}
