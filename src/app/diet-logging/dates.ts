export function today() {
  return new Date(Date.now() + 19800000).toISOString().slice(0, 10);
}
export function status(total: number, target: number, current: boolean, hasMeals = total > 0) {
  if (!hasMeals) return "No meals";
  if (total > target) return "Over target";
  return current ? "In progress" : "Within target";
}
