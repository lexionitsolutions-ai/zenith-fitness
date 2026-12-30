import { localMeal, parsePortion, portions, type Food } from "./pt-library";
import { estimate } from "./pt-calories";

// Only incomplete meals need queue metadata. Completed rows keep the legacy text format.
export const pendingPrefix = "pending-meal-v1:";
type Row = {
  part: string;
  result?: { food: string; kcal: number; macros?: number[] };
  attempts: number;
};
type Job = { rows: Row[]; next: number; revision: string };
export function pendingJob(text: string): Job | null {
  return text.startsWith(pendingPrefix)
    ? JSON.parse(text.slice(pendingPrefix.length))
    : null;
}
function lines(rows: Row[]) {
  return rows
    .map(({ part, result }) =>
      result
        ? result.food +
          " · " +
          result.kcal +
          " kcal" +
          (result.macros
            ? " - P " +
              result.macros[0] +
              " g / C " +
              result.macros[1] +
              " g / F " +
              result.macros[2] +
              " g" +
              (result.macros[3] == null
                ? ""
                : " / Fibre " + result.macros[3] + " g")
            : "")
        : part + " · Pending",
    )
    .join("\n");
}
export function readable(text: string) {
  const job = pendingJob(text);
  return job ? lines(job.rows) : text;
}
export function snapshot(rows: Row[], next = 0) {
  return {
    kcal: rows.reduce((sum, row) => sum + (row.result?.kcal ?? 0), 0),
    breakdown: rows.every((row) => row.result)
      ? lines(rows)
      : pendingPrefix +
        JSON.stringify({ rows, next, revision: crypto.randomUUID() }),
  };
}
export function prepareMeal(description: string, custom: Food[]) {
  const rows: Row[] = [];
  for (const { part } of portions(description)) {
    if (!part.trim()) continue;
    const { amount, food } = parsePortion(part);
    if (!amount || !Number.isFinite(amount) || !food) return null;
    rows.push({
      part: part.trim(),
      result: localMeal(part, custom)?.[0],
      attempts: 0,
    });
  }
  return rows.length ? snapshot(rows) : null;
}

export async function processPending(job: Job, custom: Food[], dob: Date) {
  const waiting = job.rows.filter((row) => !row.result);
  for (const row of waiting) row.result = localMeal(row.part, custom)?.[0];
  const remaining = waiting
    .filter((row) => !row.result)
    .sort((a, b) => a.attempts - b.attempts);
  if (!remaining.length) return snapshot(job.rows);
  // Batch fresh misses. Isolate failures so one ambiguous item cannot block siblings.
  const attempts = remaining[0].attempts;
  const batch = remaining
    .filter((row) => row.attempts === attempts)
    .slice(0, attempts ? 1 : 6);
  const result = await estimate(
    batch.map((row) => row.part).join(", "),
    custom,
    dob,
  );
  batch.forEach((row, i) => {
    row.attempts++;
    if (result?.length === batch.length) row.result = result[i];
  });
  const outstanding = remaining.filter((row) => !row.result);
  const delay =
    !outstanding.length || outstanding.some((row) => !row.attempts) || result
      ? 0
      : attempts === 0
        ? 30000
        : attempts === 1
          ? 120000
          : 3600000;
  return snapshot(job.rows, Date.now() + delay);
}
