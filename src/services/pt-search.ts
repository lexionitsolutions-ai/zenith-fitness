import Fuse from "fuse.js";
import {
  base,
  catalogWith,
  calculate,
  names,
  parsePortion,
  portions,
  type Food,
} from "./pt-library";
const index = base.map((row) => ({ row, terms: names(row) }));
let fuzzy: Fuse<(typeof index)[number]> | undefined;
export function suggestions(text: string, caret: number, custom: Food[] = []) {
  const current = portions(text).find(
    ({ offset, part }) => offset <= caret && caret <= offset + part.length,
  );
  if (!current) return [];
  const { part, offset } = current;
  const parsed = parsePortion(part.slice(0, caret - offset));
  const q = parsed.food;
  if (q.length < 2 || !/[\p{L}]/u.test(q) || parsed.amount === 0) return [];
  const rows = custom.length
    ? catalogWith(custom).map((row) => ({ row, terms: names(row) }))
    : index;
  const matches = new Map<string, Food>();
  function collect(test: (term: string, i: number) => boolean) {
    for (const { row, terms } of rows) {
      if (matches.size >= 5) break;
      if (terms.some(test) && !matches.has(terms[0]))
        matches.set(terms[0], row);
    }
  }
  collect((s) => s === q);
  if (["ml", "l", "can", "glass"].includes(parsed.unit))
    collect((s, i) => i === 0 && s.startsWith(q) && s.length <= q.length + 2);
  collect((s) => s.startsWith(q));
  collect((s) => s.includes(" " + q));
  if (matches.size === 0 && q.length >= 3) {
    const finder =
      (!custom.length && fuzzy) ||
      new Fuse(rows, {
        keys: ["terms"],
        threshold: 0.32,
        ignoreLocation: true,
      });
    if (!custom.length) fuzzy = finder;
    for (const { item } of finder.search(q, { limit: 5 })) {
      if (!matches.has(item.terms[0])) matches.set(item.terms[0], item.row);
    }
  }
  return Array.from(matches.values())
    .map((row) => {
      const prefix =
        parsed.amount === undefined ? "1 " + parsed.prefix : parsed.prefix;
      const before = text.slice(0, offset) + prefix + row.name;
      const after = text.slice(offset + part.length);
      return {
        row,
        value: before + after,
        caret: before.length,
        ...calculate(row, parsed),
      };
    })
    .filter((r) => r.value.length <= 500 && r.kcal > 0 && r.kcal <= 10000);
}
