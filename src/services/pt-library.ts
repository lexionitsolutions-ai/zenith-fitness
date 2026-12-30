import india from "./pt-india.json";
import data from "./pt-usda.json";
import { foods, units } from "./pt-portions";
export type Food = {
  name: string;
  aliases: string[];
  kcal: number;
  serving: number;
  liquid: boolean;
  source: string;
  protein?: number;
  carbs?: number;
  fat?: number;
  fibre?: number;
  cup?: number;
  measures?: Partial<Record<string, number>>;
};
const extras: Record<string, string[]> = {
  chapati: [
    "chappati",
    "chappatis",
    "chapathi",
    "chapti",
    "chapatti",
    "chappathi",
  ],
  rice: ["cooked rice", "white rice", "chawal"],
  egg: ["boiled egg", "boiled eggs", "anda", "ande"],
  potato: ["batata", "aloo"],
  peanuts: ["shengdane"],
  whey: ["whey protein"],
  chai: ["milk tea"],
  oats: ["rolled oats"],
};
const regional: Food[] = foods.map(([names, kcal, serving]) => {
  const [name, ...aliases] = names.split(" ");
  return {
    name: name[0].toUpperCase() + name.slice(1),
    aliases: [...aliases, ...(extras[name] || [])],
    kcal,
    serving,
    liquid: ["milk", "coffee", "chai", "chaas", "oil"].includes(name),
    source: "Zenith estimate",
  };
});
regional.push(
  {
    name: "Coke",
    aliases: ["coca cola", "coca-cola", "regular coke"],
    kcal: 44,
    serving: 200,
    liquid: true,
    source: "Coca-Cola India Original",
  },
  {
    name: "Diet Coke",
    aliases: ["diet coca cola", "diet coca-cola", "coke diet", "dietcoke"],
    kcal: 0,
    serving: 200,
    liquid: true,
    source: "Coca-Cola India Diet Coke",
  },
  ...[
    "Misal Pav|180|250",
    "Vada Pav|280|120",
    "Pav Bhaji|160|300",
    "Aloo Paratha|240|120",
    "Chicken Biryani|185|250",
    "Masala Dosa|165|180",
    "Butter Chicken|190|200",
    "Dal Tadka|125|150",
    "Palak Paneer|150|150",
    "Peanut Butter|588|16",
    "Brown Rice|123|150",
    "Chicken Breast|165|100",
    "Egg White|52|33",
    "Sweet Lassi|95|200",
    "Gulab Jamun|320|40",
    "Puran Poli|300|90",
    "Sabudana Khichdi|190|150",
    "Thalipeeth|250|90",
    "Kanda Poha|150|150",
    "Moong Dal|105|150",
    "Jowar Bhakri|260|70",
    "Bajra Bhakri|260|70",
    "Soya Chunks|345|50",
    "Green Tea|1|200",
    "Black Coffee|2|150",
    "Coconut Water|19|200",
  ].map((line) => {
    const [name, kcal, serving] = line.split("|");
    return {
      name,
      kcal: +kcal,
      serving: +serving,
      aliases: [],
      liquid: /Tea|Lassi|Coffee|Water/.test(name),
      source: "Zenith estimate",
    };
  }),
);
// Household defaults. Juice assumes no added sugar and roughly 1 g per ml.
const juices: [string, number, string[]][] = [
  [
    "Watermelon",
    167765,
    ["water melon", "tarbooz", "tarbuj", "kalingad", "कलिंगड", "तरबूज"],
  ],
  ["Orange", 169098, ["santra"]],
  ["Apple", 173933, []],
  ["Grape", 173042, ["grapes"]],
  ["Pineapple", 169947, ["ananas"]],
  ["Pomegranate", 167787, ["anar", "dalimb"]],
  ["Carrot", 170491, ["gajar"]],
  ["Mango", 169910, ["aam"]],
  ["Papaya", 169926, []],
  ["Guava", 173044, ["peru"]],
];
for (const [fruit, id, variants] of juices) {
  const row = data.find((r) => r[2] === id)!;
  const labels = [fruit, ...variants];
  regional.push({
    name: fruit + " Juice",
    aliases: labels.flatMap((label) => [
      label + " juice",
      "fresh " + label + " juice",
      label + " juice without sugar",
      label + " juice no sugar",
      label + " रस",
      label + " ज्यूस",
    ]),
    liquid: true,
    serving: 200,
    kcal: Number(row[1]),
    source: "Unsweetened estimate · USDA FDC " + id,
  });
}
// Approximate portions for local dishes without a matching standard recipe.
for (const [name, aliases, kcal, serving, liquid] of [
  ["Sprite", ["regular sprite"], 38, 200, true],
  ["Beetroot Juice", ["beet juice", "beet root juice"], 40, 200, true],
  ["Onion Rings", ["fried onion rings"], 310, 100, false],
  ["Kothimbir Vadi", ["kothimbir wadi", "कोथिंबीर वडी"], 240, 35, false],
  ["Matki Usal", ["mataki usal", "मटकी उसळ"], 125, 150, false],
  ["Varan Bhat", ["varan bhaat", "वरण भात"], 125, 250, false],
  ["Zunka", ["jhunka", "zhunka", "झुणका"], 175, 100, false],
  [
    "Kokum Sharbat",
    ["kokam sarbat", "kokum juice", "कोकम सरबत"],
    45,
    200,
    true,
  ],
  [
    "Sugarcane Juice",
    ["usacha ras", "ganne ka juice", "ऊसाचा रस"],
    65,
    200,
    true,
  ],
  ["Mango Mastani", ["mastani mango", "आंबा मस्तानी"], 160, 300, true],
  ["Kanda Bhaji", ["onion pakoda", "कांदा भजी"], 300, 80, false],
  ["Sabudana Vada", ["sabudana wada", "साबुदाणा वडा"], 280, 60, false],
  ["Pithla", ["pithale", "पिठलं"], 115, 150, false],
  ["Solkadhi", ["sol kadhi", "सोलकढी"], 65, 150, true],
  ["Modak", ["ukadiche modak", "मोदक"], 250, 50, false],
  ["Brinjal", ["baingan", "vangi", "वांगी"], 25, 100, false],
  ["Green Chilli", ["hari mirch", "hirvi mirchi"], 40, 5, false],
] as const)
  regional.push({
    name,
    aliases: [...aliases],
    kcal,
    serving,
    liquid,
    source: "Zenith estimate",
  });

export const key = (s: string) =>
  s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
export const names = (food: Food) => [food.name, ...food.aliases].map(key);
const spellings: Record<string, string[]> = {
  "Misal Pav": ["misal paav", "मिसळ पाव"],
  "Vada Pav": ["wada pav", "vadapav", "वडा पाव"],
  "Pav Bhaji": ["pavbhaji", "पाव भाजी"],
  Thalipeeth: ["thalipith", "थालीपीठ"],
  "Puran Poli": ["puranpoli", "पुरणपोळी"],
  "Sabudana Khichdi": ["sabudana khichadi", "साबुदाणा खिचडी"],
  "Watermelon raw": [
    "watermelon",
    "water melon",
    "tarbuj",
    "kalingad",
    "कलिंगड",
  ],
  "Mangos raw": ["mango", "aam", "amba"],
  "Oranges raw all commercial varieties": ["orange", "santra"],
  "Cashewnut (Kaju)": ["cashew", "kaju"],
  Curd: ["दही"],
  Peanuts: ["groundnut", "mungfali"],
};
const equivalent = new Map(
  Object.entries({
    "cashewnut (kaju)": "cashew nut",
    chilgoza: "pine seed",
    "khesari dhal": "khesari dal",
    "arrow root flour": "arrowroot flour",
    "jack fruit raw": "jackfruit raw",
    "pancakes whole-wheat dry mix incomplete":
      "pancakes whole wheat dry mix incomplete",
    "curd (dahi)": "curd",
    "buttermilk (chaas)": "chaas",
    "channa cow milk (paneer)": "paneer",
    "groundnut (mungfali)": "peanuts",
    "melon water (tarbuj)": "watermelon raw",
    soyabean: "soybean",
    "lichi (litchi)": "litchi",
    "jackfruit ripe (kathal)": "jack fruit ripe",
  }),
);
function buildCatalog() {
  const rows = new Map<string, Food>();
  const claims = new Map<string, Set<Food>>();
  function claim(alias: string, row: Food) {
    const k = key(alias);
    if (!k || k === key(row.name)) return;
    if (!claims.has(k)) claims.set(k, new Set());
    claims.get(k)!.add(row);
  }
  function add(input: Food) {
    const k = key(input.name);
    const target = equivalent.get(k) ?? (k === "roti" ? "chapati" : k);
    const row: Food = rows.get(target) ?? { ...input, aliases: [] };
    rows.set(target, row);
    for (const alias of [
      input.name,
      ...input.aliases,
      ...(spellings[input.name] ?? []),
    ])
      claim(alias, row);
  }
  for (const row of regional) add(row);
  // Existing named portions take precedence. Only add new aliases for duplicate foods.
  for (const [name, kcal, id, cup] of data)
    add({
      name: String(name),
      kcal: +kcal,
      serving: 100,
      aliases: [],
      liquid: false,
      source: "USDA FDC " + id,
      cup: +cup,
    });
  for (const row of india) add(row);
  const index = new Map(rows);
  for (const [term, owners] of claims) {
    if (rows.has(term)) continue;
    const owner =
      owners.size === 1
        ? [...owners][0]
        : [...owners].find((r) => regional.some((x) => x.name === r.name));
    if (!owner) continue;
    owner.aliases.push(term);
    index.set(term, owner);
  }
  // Show local foods before verbose USDA descriptions in prefix search.
  const ordered = [...rows.values()].sort(
    (a, b) =>
      Number(a.source.startsWith("USDA")) - Number(b.source.startsWith("USDA")),
  );
  return { ordered, index };
}
const { ordered: base, index: lookup } = buildCatalog();
export { base };
export function catalogWith(custom: Food[]) {
  if (!custom.length) return base;
  const overrides = new Map(custom.map((row) => [key(row.name), row]));
  const effective = base.map((row) => {
    const replace = overrides.get(key(row.name));
    if (!replace) return row;
    overrides.delete(key(row.name));
    return {
      ...replace,
      aliases: [...new Set([...row.aliases, ...replace.aliases])],
    };
  });
  return [...overrides.values(), ...effective];
}
const quantity = String.raw`(?:1\/2|1\/4|[0-9०-९]*[.]?[0-9०-९]+|(?:half|quarter|ek|one)\b)`;
const nextQuantity = quantity.replace(
  "half|quarter|ek|one",
  "(?:half|quarter)(?=\\s+(?:bowl|wati|cup|plate|spoon|glass|katori))|ek|one",
);
const separator = new RegExp(
  "([,;+।\\n]+\\s*|\\s+(?:(?:and|aur|ani|with|आणि|और)\\s+)?(?=" +
    nextQuantity +
    "))",
  "gi",
);
const start = new RegExp("^\\s*(" + quantity + ")\\s*", "i");
export function portions(input: string) {
  const result = [];
  let offset = 0;
  for (const [i, part] of input.split(separator).entries()) {
    if (i % 2 === 0) result.push({ part, offset });
    offset += part.length;
  }
  return result;
}
export function parsePortion(part: string) {
  const match = part.match(start);
  const raw = match?.[1]
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406));
  const amount =
    raw === undefined
      ? undefined
      : ["half", "1/2"].includes(raw)
        ? 0.5
        : ["quarter", "1/4"].includes(raw)
          ? 0.25
          : ["one", "ek"].includes(raw)
            ? 1
            : Number(raw);
  const rest = part.slice(match?.[0].length || 0).trimStart();
  const first = rest.split(/\s/)[0].toLowerCase();
  const token = first === "glasses" ? "glass" : first.replace(/(?<!s)s$/, "");
  const unit =
    token === "watti" ? "wati" : Object.hasOwn(units, token) ? token : "";
  const food = unit ? rest.replace(/^\S+\s*(?:of\s+)?/i, "") : rest;
  return {
    amount,
    unit,
    food: key(food),
    prefix: part.slice(0, part.length - food.length),
  };
}
export function calculate(row: Food, portion: ReturnType<typeof parsePortion>) {
  const { amount = 1, unit } = portion;
  let weight = units[unit] || row.serving;
  if (["cup", "कप"].includes(unit) && row.cup) weight = row.cup;
  if (["bowl", "wati", "vati", "katori", "वाटी", "कटोरी"].includes(unit)) {
    const density: Record<string, number> = {
      Poha: 0.75,
      Oats: 0.35,
      Sprouts: 0.65,
      Peanuts: 0.6,
      Almond: 0.55,
    };
    weight *= density[row.name] ?? (row.cup ? row.cup / 240 : 1);
  }
  const measure = ["wati", "vati", "वाटी", "कटोरी"].includes(unit)
    ? "katori"
    : unit;
  weight = row.measures?.[measure] ?? weight;
  const grams = amount * weight;
  return {
    food:
      row.name +
      " (~" +
      Number(grams.toFixed(2)) +
      (row.liquid ? " ml" : " g") +
      ")",
    ...(row.protein != null && row.carbs != null && row.fat != null
      ? {
          macros: [
            row.protein,
            row.carbs,
            row.fat,
            ...(row.fibre == null ? [] : [row.fibre]),
          ].map((n) => Number(((n * grams) / 100).toFixed(2))),
        }
      : {}),
    kcal: Math.round((grams * row.kcal) / 100),
  };
}
export function resolveFood(food: string, custom: Food[]) {
  const match = lookup.get(key(food));
  return (
    custom.find(
      (r) =>
        names(r).includes(food) || key(r.name) === match?.name.toLowerCase(),
    ) || match
  );
}
export function localMeal(input: string, custom: Food[] = []) {
  const items = [];
  for (const { part } of portions(input)) {
    if (!part.trim()) continue;
    const portion = parsePortion(part);
    const row = resolveFood(portion.food, custom);
    if (!row || !portion.amount || portion.amount <= 0) return null;
    const item = calculate(row, portion);
    if (!Number.isFinite(item.kcal) || item.kcal < 0 || item.kcal > 10000)
      return null;
    items.push(item);
  }
  return items.length ? items : null;
}
