import catalog from "./meal-nutrients.json";

// Approximate protein, carbohydrates and fat per 100 g/ml for Zenith portions.
const profiles: Record<string, number[]> = {
  ...catalog,
  chapati: [10, 55, 4.5],
  bhakri: [8, 53, 1.8],
  dal: [5, 15, 2.8],
  rice: [2.7, 28, 0.3],
  poha: [3, 25, 4.2],
  sabji: [3, 12, 4.5],
  oil: [0, 0, 100],
  ghee: [0, 0, 100],
  butter: [0.9, 0.1, 81],
  sugar: [0, 100, 0],
  chai: [1, 7, 1.4],
  coffee: [1, 7, 1.4],
  chaas: [1.5, 3, 1.3],
  milk: [3.2, 4.8, 3.4],
  "skimmed milk": [3.4, 5, 0.1],
  curd: [3.5, 4.7, 3.5],
  paneer: [18, 2, 20.5],
  chicken: [31, 0, 3.6],
  "chicken breast": [31, 0, 3.6],
  fish: [22, 0, 7],
  egg: [12.6, 1.1, 10.6],
  "egg white": [10.9, 0.7, 0.2],
  banana: [1.1, 22.8, 0.3],
  apple: [0.3, 13.8, 0.2],
  almond: [21, 22, 50],
  whey: [80, 8, 5],
  oats: [13, 68, 6.5],
  bread: [9, 49, 3.2],
  idli: [4, 30, 1],
  dosa: [4, 29, 4.2],
  upma: [3, 20, 4.2],
  paratha: [7, 45, 10],
  khichdi: [4, 20, 2.7],
  chole: [7, 21, 4.2],
  rajma: [7, 20, 4],
  biryani: [7, 24, 6.8],
  peanuts: [26, 16, 49],
  potato: [1.9, 20, 0.1],
  sprouts: [7, 16, 1],
  sprite: [0, 9.5, 0],
  coke: [0, 11, 0],
  "diet coke": [0, 0, 0],
  "beetroot juice": [1, 9, 0],
  "black coffee": [0.3, 0, 0],
  "green tea": [0, 0, 0],
};
export function macroTotals(meals: string[]) {
  const values = [0, 0, 0];
  let partial = false;
  for (const meal of meals)
    for (const line of meal.split("\n")) {
      const portion = line.match(/^(.+) \(~([\d.]+) (?:g|ml)\)/);
      const stored = line.match(/P ([\d.]+) g .*C ([\d.]+) g .*F ([\d.]+) g$/);
      const key = portion?.[1].toLowerCase();
      const profile =
        key && Object.hasOwn(profiles, key) ? profiles[key] : null;
      if (stored)
        values.forEach((_, i) => (values[i] += Number(stored[i + 1])));
      else if (profile && portion)
        profile.forEach(
          (n, i) => (values[i] += (n * Number(portion[2])) / 100),
        );
      else partial = true;
    }
  return { values: values.map((v) => Math.round(v * 10) / 10), partial };
}
