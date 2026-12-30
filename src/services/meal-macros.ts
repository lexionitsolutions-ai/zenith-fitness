import catalog from "./meal-nutrients.json";

// Approximate protein, carbohydrates and fat per 100 g/ml for Zenith portions.
const profiles: Record<string, number[]> = {
  ...catalog,
  chapati: [10, 55, 4.5, 8],
  bhakri: [8, 53, 1.8, 7],
  dal: [5, 15, 2.8, 3.5],
  rice: [2.7, 28, 0.3, 0.4],
  poha: [3, 25, 4.2, 1.7],
  sabji: [3, 12, 4.5, 3],
  oil: [0, 0, 100, 0],
  ghee: [0, 0, 100, 0],
  butter: [0.9, 0.1, 81, 0],
  sugar: [0, 100, 0, 0],
  chai: [1, 7, 1.4, 0],
  coffee: [1, 7, 1.4, 0],
  chaas: [1.5, 3, 1.3, 0],
  milk: [3.2, 4.8, 3.4, 0],
  "skimmed milk": [3.4, 5, 0.1, 0],
  curd: [3.5, 4.7, 3.5, 0],
  paneer: [18, 2, 20.5, 0],
  chicken: [31, 0, 3.6, 0],
  "chicken breast": [31, 0, 3.6, 0],
  fish: [22, 0, 7, 0],
  egg: [12.6, 1.1, 10.6, 0],
  "egg white": [10.9, 0.7, 0.2, 0],
  banana: [1.1, 22.8, 0.3, 2.6],
  apple: [0.3, 13.8, 0.2, 2.4],
  almond: [21, 22, 50, 12.5],
  whey: [80, 8, 5, 0],
  oats: [13, 68, 6.5, 10],
  bread: [9, 49, 3.2, 2.7],
  idli: [4, 30, 1, 1],
  dosa: [4, 29, 4.2, 1.5],
  upma: [3, 20, 4.2, 2],
  paratha: [7, 45, 10, 4],
  khichdi: [4, 20, 2.7, 2],
  chole: [7, 21, 4.2, 6],
  rajma: [7, 20, 4, 6],
  biryani: [7, 24, 6.8, 1.2],
  peanuts: [26, 16, 49, 8.5],
  potato: [1.9, 20, 0.1, 1.8],
  sprouts: [7, 16, 1, 4],
  sprite: [0, 9.5, 0, 0],
  coke: [0, 11, 0, 0],
  "diet coke": [0, 0, 0, 0],
  "beetroot juice": [1, 9, 0, 0.5],
  "black coffee": [0.3, 0, 0, 0],
  "green tea": [0, 0, 0, 0],
};
export function macroTotals(meals: string[]) {
  const values = [0, 0, 0, 0];
  const known = [false, false, false, false];
  let partial = false;
  for (const meal of meals)
    for (const line of meal.split("\n")) {
      const portion = line.match(/^(.+) \(~([\d.]+) (?:g|ml)\)/);
      const stored = line.match(
        /P ([\d.]+) g .*C ([\d.]+) g .*F ([\d.]+) g(?: \/ Fibre ([\d.]+) g)?$/,
      );
      const key = portion?.[1].toLowerCase();
      const profile =
        key && Object.hasOwn(profiles, key) ? profiles[key] : null;
      values.forEach((_, i) => {
        const grams =
          stored?.[i + 1] != null
            ? Number(stored[i + 1])
            : profile?.[i] != null && portion
              ? (profile[i] * Number(portion[2])) / 100
              : null;
        if (grams == null || !Number.isFinite(grams)) partial = true;
        else {
          known[i] = true;
          values[i] += grams;
        }
      });
    }
  return {
    values: values.map((v, i) =>
      meals.length && !known[i] ? null : Math.round(v * 10) / 10,
    ),
    partial,
  };
}
