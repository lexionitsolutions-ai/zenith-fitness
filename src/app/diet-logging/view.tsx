import { FoodCredits } from "@/components/diet/food-credits";
import { available } from "@/services/pt-gemini";
import { FoodInput } from "./food-input";
import { customFoods } from "@/services/pt-custom";
import { prisma as db } from "@/lib/database/prisma";
import { Form } from "./form";
import { today, status } from "./dates";
import Link from "next/link";
export const wrap =
  "safe-x safe-bottom mx-auto max-w-xl space-y-4 px-4 pt-[calc(1.5rem+env(safe-area-inset-top))] [&_input]:rounded-xl [&_input]:bg-black/40 [&_input]:p-3 [&_input]:w-full [&_input]:min-w-0";
export const card =
  "rounded-2xl border border-white/10 bg-[#10201b] p-4 space-y-3";
type TargetData = { goal: string; kcal: number };
export function Target({
  member,
  planId,
  target,
}: {
  member?: { id: string; admissionId: string };
  planId?: string;
  target?: TargetData;
}) {
  return (
    <Form
      op={member ? "assign" : "update"}
      planId={planId}
      label={member ? "Add as my PT member" : "Update from today"}
    >
      {member && (
        <>
          <input type="hidden" name="memberId" value={member.id} />
          <input type="hidden" name="admissionId" value={member.admissionId} />
        </>
      )}
      <select
        className="w-full rounded-xl bg-black/40 p-3"
        name="goal"
        required
        defaultValue={target?.goal || ""}
      >
        <option value="" disabled>
          Select goal
        </option>
        <option>Muscle Gain</option>
        <option>Weight Loss</option>
      </select>
      <label className="block">
        Daily target (kcal)
        <input
          name="kcal"
          required
          type="number"
          min={1}
          max={20000}
          defaultValue={target?.kcal}
        />
      </label>
    </Form>
  );
}
export async function Diet({
  where,
  trainer = false,
  day,
}: {
  where: { id: string; trainerId: string } | { memberId: string };
  trainer?: boolean;
  day?: string;
}) {
  const now = today();
  const p = await db.ptPlan.findFirst({
    where: { ...where, endedAt: null },
    include: {
      member: {
        select: { fullName: true, admissionId: true, birthDate: true },
      },
      targets: { orderBy: { day: "desc" } },
    },
  });
  if (!p) return <p>No active PT assignment.</p>;
  const date =
    day &&
    /^\d{4}-\d\d-\d\d$/.test(day) &&
    day >= p.started &&
    day <= now &&
    Number.isFinite(Date.parse(day))
      ? day
      : now;
  const month = date.slice(0, 7),
    first = month + "-01";
  const shift = (n: number) =>
    new Date(Date.parse(first) + 86400000 * n).toISOString().slice(0, 10);
  const next = shift(32).slice(0, 7) + "-01";
  const meals = await db.ptMeal.findMany({
    where: { planId: p.id, day: { gte: first, lt: next } },
    orderBy: { createdAt: "asc" },
  });
  const selected = meals.filter((m) => m.day === date);
  const target = (d: string) => p.targets.find((t) => t.day <= d)!;
  const totals = new Map<string, number>();
  for (const m of meals) totals.set(m.day, (totals.get(m.day) || 0) + m.kcal);
  const total = totals.get(date) || 0,
    t = target(date),
    editable = !trainer && date === now;
  const url = (d: string) =>
    (trainer ? "/staff/pt-diet?id=" + p.id + "&" : "/diet-logging?") +
    "day=" +
    d;
  const color = (d: string) =>
    ({
      "No meals": "text-gray-400 bg-white/5",
      "Over target": "text-red-300 bg-red-500/15",
      "In progress": "text-amber-300 bg-amber-500/10",
      "Within target": "text-green-300 bg-green-500/15",
    })[status(totals.get(d) || 0, target(d).kcal, d === now)];
  const planId = p.id;
  const custom = editable ? await customFoods() : [];
  function editor(meal?: (typeof meals)[number]) {
    return (
      <Form
        op="meal"
        label={meal ? "Recalculate & save" : "Calculate & save meal"}
        planId={planId}
      >
        <input type="hidden" name="day" value={date} />
        {meal && <input type="hidden" name="mealId" value={meal.id} />}
        <FoodInput
          key={meal?.description}
          initial={meal?.description}
          custom={custom}
        />
      </Form>
    );
  }
  return (
    <>
      {trainer && (
        <>
          <h1 className="text-2xl font-bold">
            {p.member.fullName} · {p.member.admissionId}
          </h1>
          <details className={card}>
            <summary>Manage PT plan</summary>
            <Target planId={p.id} target={p.targets[0]} />
            <Form op="remove" planId={p.id} label="Remove PT member" />
          </details>
        </>
      )}
      <section className={card}>
        <p>
          {date === now ? "Today" : date} · {t.goal}
        </p>
        <h2 className="text-2xl font-bold">
          {total} / {t.kcal} kcal
        </h2>
        <div className="h-2 overflow-hidden rounded-full bg-black/40">
          <div
            className={
              total > t.kcal ? "h-full bg-red-400" : "h-full bg-green-400"
            }
            style={{ width: Math.min(100, (total / t.kcal) * 100) + "%" }}
          />
        </div>
        <p className={"rounded-lg p-2 " + color(date)}>
          {status(total, t.kcal, date === now)} · {Math.abs(t.kcal - total)}{" "}
          kcal{" "}
          {total > t.kcal
            ? "over"
            : date === now
              ? "remaining"
              : "below target"}
        </p>
        <small>Estimated calories · Times in IST</small>
      </section>
      {selected.map((m, i) => (
        <article key={m.id} className={card}>
          <b>
            Meal {i + 1} ·{" "}
            {m.createdAt.toLocaleTimeString("en-IN", {
              timeZone: "Asia/Kolkata",
              hour: "numeric",
              minute: "2-digit",
            })}
          </b>
          <p className="break-words">{m.description}</p>
          <details>
            <summary className="text-amber-300">
              {m.kcal} kcal · Breakdown
            </summary>
            <p className="whitespace-pre-line text-sm">{m.breakdown}</p>
          </details>
          {editable && (
            <details>
              <summary>Edit meal</summary>
              {editor(m)}
              <Form op="delete" label="Delete meal" planId={p.id}>
                <input type="hidden" name="mealId" value={m.id} />
              </Form>
            </details>
          )}
        </article>
      ))}
      {editable && (
        <section className={card}>
          <b>Meal {selected.length + 1}</b>
          <p className="text-sm text-white/70">
            Include a quantity for each food. Your trainer can see saved meals.{" "}
            {available(p.member.birthDate) &&
              "Only unknown food names go to Google Gemini for estimates. Google may review these names. Enter foods only, without personal details."}
          </p>
          {editor()}
          <FoodCredits />
          <details className="text-sm">
            <summary>Food suggestions &amp; portions</summary>Type a quantity
            and two letters, then select a food. Separate foods with commas.
            Household portions are approximate. For precision, use grams or ml.
            USDA FoodData Central (SR Legacy) entries default to 100 g unless
            you specify a quantity and unit.
          </details>
        </section>
      )}
      <section className={card}>
        <div className="flex justify-between">
          <b>History · {month}</b>
          <Link href={url(now)}>Today</Link>
        </div>
        <div className="flex justify-between">
          {first > p.started && <Link href={url(shift(-1))}>‹ Previous</Link>}
          {next <= now && <Link href={url(next)}>Next ›</Link>}
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-sm">
          {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((s) => (
            <span key={s}>{s}</span>
          ))}
          {Array.from({ length: 31 }, (_, i) => shift(i))
            .filter((d) => d < next)
            .map((d, i) => (
              <div
                key={d}
                style={
                  i === 0
                    ? {
                        gridColumnStart:
                          ((new Date(first).getUTCDay() + 6) % 7) + 1,
                      }
                    : undefined
                }
              >
                {d >= p.started && d <= now ? (
                  <Link
                    href={url(d)}
                    className={
                      "block rounded-lg py-3 " +
                      color(d) +
                      (date === d ? " ring-1 ring-white" : "")
                    }
                  >
                    {i + 1}
                  </Link>
                ) : (
                  <span className="block py-3 opacity-30">{i + 1}</span>
                )}
              </div>
            ))}
        </div>
        <p className="text-xs">
          🟢 Within target · 🔴 Over · 🟡 In progress · ⚪ No meals
        </p>
      </section>
    </>
  );
}
