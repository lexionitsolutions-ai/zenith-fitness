import {
  localMeal,
  parsePortion,
  portions,
  resolveFood,
  type Food,
} from "./pt-library";
import { lookupUnknown } from "./pt-gemini";
export { localMeal } from "./pt-library";
export async function estimate(
  input: string,
  custom: Food[] = [],
  birthDate?: Date | null,
) {
  const local = localMeal(input, custom);
  if (local) return local;
  const missing = new Set<string>();
  for (const { part } of portions(input)) {
    if (!part.trim()) continue;
    const parsed = parsePortion(part);
    if (!parsed.amount || !parsed.food) return null;
    if (!resolveFood(parsed.food, custom)) missing.add(parsed.food);
    else if (!localMeal(part, custom)) return null;
  }
  if (!missing.size) return null;
  const additional: Food[] = [];
  const names = [...missing];
  for (let i = 0; i < names.length; i += 6) {
    const batch = await lookupUnknown(names.slice(i, i + 6), birthDate);
    if (!batch) return null;
    additional.push(...batch);
  }
  const result = localMeal(input, [...custom, ...additional]);
  return (
    result?.map((item) =>
      additional.some((row) => item.food.startsWith(row.name + " (~"))
        ? { ...item, food: item.food + " · Gemini estimate" }
        : item,
    ) ?? null
  );
}
