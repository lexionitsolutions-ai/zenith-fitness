import type { DietPlan } from "@/lib/diet-plan";
import { PlanCard } from "@/components/diet/plan-card";
import { DownloadPlan } from "@/components/diet/download-plan";
import { macroTotals } from "@/services/meal-macros";
import { pendingJob, readable } from "@/services/pt-pending";
import { RetryEstimate } from "./retry";
import { available } from "@/services/pt-gemini";
import { loggingAccess } from "@/services/calorie-log";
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
  plan,
  day,
}: {
  where: { id: string; trainerId: string } | { memberId: string };
  trainer?: boolean;
  plan?: DietPlan;
  day?: string;
}) {
  const now = today();
  const access =
    "memberId" in where ? await loggingAccess(where.memberId) : null;
  if (!trainer && !access) return <p>Active membership required.</p>;
  const found = await db.ptPlan.findFirst({
    where: { ...where, ...(access ? { id: access.id } : {}), endedAt: null },
    include: {
      member: {
        select: { fullName: true, admissionId: true, birthDate: true },
      },
      targets: { orderBy: { day: "desc" } },
    },
  });
  const p =
    found ??
    (access && !access.pt
      ? {
          id: access.id,
          started: now,
          member: {
            birthDate: access.birthDate,
            fullName: "",
            admissionId: "",
          },
          targets: [],
        }
      : null);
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
  const pending = meals
    .flatMap((m) => {
      const job = pendingJob(m.breakdown);
      return job ? [{ id: m.id, day: m.day, next: job.next }] : [];
    })
    .sort((a, b) => a.next - b.next);
  const pendingDays = new Set(pending.map((m) => m.day));
  const retry = pending[0];
  const ai = available(p.member.birthDate);
  const selected = meals.filter((m) => m.day === date);
  const nutrients = macroTotals(selected.map((m) => readable(m.breakdown)));
  const target = (d: string) =>
    d === now && access?.kcal
      ? { goal: "Diet plan", kcal: access.kcal }
      : (p.targets.find((t) => t.day <= d) ?? {
          goal: "Daily intake",
          kcal: 0,
        });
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
    !target(d).kcal
      ? "bg-white/5 text-white/70"
      : pendingDays.has(d)
        ? "bg-amber-500/10 text-amber-300"
        : {
            "No meals": "text-gray-400 bg-white/5",
            "Over target": "text-red-300 bg-red-500/15",
            "In progress": "text-amber-300 bg-amber-500/10",
            "Within target": "text-green-300 bg-green-500/15",
          }[
            status(totals.get(d) || 0, target(d).kcal, d === now, totals.has(d))
          ];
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
          ai={ai}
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
      {retry && ai && (
        <RetryEstimate id={retry.id} planId={planId} next={retry.next} />
      )}
      <section
        className={
          card +
          " bg-gradient-to-br from-[#173c31] to-[#0c1b17] border-amber-300/30"
        }
      >
        <p className="text-xs font-bold uppercase tracking-widest text-amber-200">
          {date === now ? "Today" : date} · {t.goal}
        </p>
        <h2 className="text-2xl font-bold">
          {pendingDays.has(date) && "So far · "}
          {total.toLocaleString("en-IN")}
          {t.kcal ? " / " + t.kcal.toLocaleString("en-IN") : ""} kcal
        </h2>
        {t.kcal > 0 && (
          <>
            <div className="h-2 overflow-hidden rounded-full bg-black/40">
              <div
                className={
                  pendingDays.has(date)
                    ? "h-full bg-amber-400"
                    : total > t.kcal
                      ? "h-full bg-red-400"
                      : "h-full bg-green-400"
                }
                style={{ width: Math.min(100, (total / t.kcal) * 100) + "%" }}
              />
            </div>
            <p className={"rounded-lg p-2 " + color(date)}>
              {pendingDays.has(date) ? (
                "Saved · Calorie total pending"
              ) : (
                <>
                  {status(total, t.kcal, date === now, selected.length > 0)} ·{" "}
                  {Math.abs(t.kcal - total)} kcal{" "}
                  {total > t.kcal
                    ? "over"
                    : date === now
                      ? "remaining"
                      : "below target"}
                </>
              )}
            </p>
          </>
        )}
        {editable && (
          <>
            {plan?.maintenance && (
              <p className="text-xs text-white/65">
                Maintenance {plan.maintenance}/day
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                "Protein",
                "Carbohydrates",
                "Healthy fats",
                "Dietary fibre",
              ].map((label, i) => {
                const target = plan?.macros[i]?.[1] || access?.macros[i]?.[1];
                const amount = nutrients.values[i];
                return (
                  <div
                    key={label}
                    className="rounded-2xl bg-black/25 px-3 py-2.5"
                  >
                    <div className="text-xs text-white/75">
                      {["\u{1F969}", "\u{1F35A}", "\u{1F951}", "\u{1F957}"][i]}{" "}
                      {label}
                    </div>
                    <div className="mt-1 text-sm font-semibold tabular-nums">
                      <strong className="text-base text-emerald-300">
                        {amount ?? "-"}
                      </strong>
                      {target ? " / " + target : " g"}
                    </div>
                  </div>
                );
              })}
            </div>
            {plan &&
              (plan.current || plan.weight || plan.goal || plan.duration) && (
                <div className="border-t border-white/10 pt-3">
                  {(plan.current || plan.weight) && (
                    <div className="flex items-center justify-between text-sm">
                      <div>
                        <span className="block text-xs text-white/65">
                          Current weight
                        </span>
                        <b>{plan.current || "-"}</b>
                      </div>
                      <span className="text-amber-300">&rarr;</span>
                      <div className="text-right">
                        <span className="block text-xs text-white/65">
                          Target weight
                        </span>
                        <b className="text-amber-200">{plan.weight || "-"}</b>
                      </div>
                    </div>
                  )}
                  <p className="mt-1 text-xs text-white/70">
                    {[plan.goal, plan.duration].filter(Boolean).join(" / ")}
                  </p>
                </div>
              )}
          </>
        )}
        <p className="text-xs text-white/60">
          {nutrients.partial
            ? "Partial estimates. Some nutrients unavailable."
            : "Estimated intake."}{" "}
          Times in IST
        </p>
      </section>
      {plan && (
        <div className="flex justify-end">
          <DownloadPlan plan={plan} />
        </div>
      )}
      {editable && (
        <section id="log-meal" className={card + " scroll-mt-24"}>
          <b>Log meal {selected.length + 1}</b>
          {editor()}
          <p className="update-note text-xs text-white/60">
            iPhone users, update Zenith for voice logging. Not yet on Android.
          </p>
        </section>
      )}
      {selected.length > 0 && (
        <h2 className="text-lg font-bold">Saved meals</h2>
      )}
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
          {pendingJob(m.breakdown) && (
            <p role="status" className="text-sm text-amber-200">
              {ai
                ? "Meal saved. Unmatched items are pending. We’ll retry automatically. Check the breakdown for items you can clarify."
                : !p.member.birthDate
                  ? "Meal saved. Ask staff to add your birth date for adult AI estimates, or choose a suggested food."
                  : "Meal saved. AI estimates are unavailable for this account. Choose a suggested food to complete the total."}
            </p>
          )}
          <details>
            <summary className="text-amber-300">
              {pendingJob(m.breakdown) && "So far · "}
              {m.kcal} kcal · Breakdown
            </summary>
            <p className="whitespace-pre-line text-sm">
              {readable(m.breakdown)}
            </p>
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
      {plan && (
        <div id="my-plan" className="scroll-mt-24">
          <PlanCard plan={plan} mealsOnly />
        </div>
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
                    {pendingDays.has(d) && "…"}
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
