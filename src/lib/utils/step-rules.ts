import { DAILY_VISIT_POINTS, indiaBusinessDate } from "./point-rules";

export const STEP_MILESTONES = [8000, 10000, 12000, 14000, 15555] as const;
export const STEP_HISTORY_DAYS = 7;

export function stepReward(steps: number) {
  return STEP_MILESTONES.filter(threshold => steps >= threshold).length;
}

export function remainingActivityPoints(alreadyEarned: number, requested = DAILY_VISIT_POINTS) {
  return Math.max(0, Math.min(requested, DAILY_VISIT_POINTS - alreadyEarned));
}

export function indiaDayBounds(businessDate: Date) {
  const start = new Date(businessDate.getTime() - 330 * 60_000);
  return { start, end: new Date(start.getTime() + 86_400_000) };
}

export function validStepDate(value: string, now = new Date()) {
  const date = new Date(`${value}T00:00:00.000Z`);
  const age = (indiaBusinessDate(now).getTime() - date.getTime()) / 86_400_000;
  return Number.isFinite(age) && age >= 0 && age < STEP_HISTORY_DAYS && date.toISOString().slice(0, 10) === value;
}
