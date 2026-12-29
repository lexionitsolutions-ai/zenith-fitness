import { pendingJob } from "@/services/pt-pending";
import { Diet, Target, card, wrap } from "../../diet-logging/view";
import { today } from "../../diet-logging/dates";
import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { prisma as db } from "@/lib/database/prisma";
import Link from "next/link";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; q?: string; day?: string }>;
}) {
  const user = await getSession();
  if (!user) redirect("/login");
  if (user.role !== "STAFF") redirect("/");
  const trainerId = user.userId;
  const { id, q, day } = await searchParams;
  if (id)
    return (
      <main className={wrap}>
        <Link href="/staff/pt-diet">← All PT members</Link>
        <Diet where={{ id, trainerId }} trainer day={day} />
      </main>
    );
  const matches =
    q && /^\d{1,15}$/.test(q)
      ? await db.member.findMany({
          where: {
            OR: [{ admissionId: q }, { admissionId: { endsWith: "-" + q } }],
          },
          orderBy: { admissionId: "asc" },
          select: {
            admissionId: true,
            id: true,
            fullName: true,
            ptPlans: { where: { endedAt: null, trainerId:{not:null} }, select: { id: true } },
          },
        })
      : [];
  const plans = await db.ptPlan.findMany({
    where: { trainerId, endedAt: null },
    include: {
      member: { select: { fullName: true, admissionId: true } },
      targets: { orderBy: { day: "desc" }, take: 1 },
      meals: {
        where: { day: today() },
        select: { kcal: true, breakdown: true },
      },
    },
    orderBy: { member: { fullName: "asc" } },
  });
  return (
    <main className={wrap}>
      <h1 className="text-3xl font-bold">PT Diet Follow Up</h1>
      <details open={!!q} className={card}>
        <summary className="cursor-pointer text-amber-300">
          + Add PT member
        </summary>
        <form className="flex gap-3">
          <input
            required
            name="q"
            inputMode="numeric"
            pattern="[0-9]+"
            placeholder="Numeric member ID"
            defaultValue={q}
          />
          <button>Search</button>
        </form>
        {matches.length > 1 && (
          <p className="text-amber-200">
            Multiple matches. Check the full ID before assigning.
          </p>
        )}
        {matches.map((member) => (
          <div
            className="space-y-3 border-t border-white/10 pt-3"
            key={member.id}
          >
            <b>
              {member.fullName} · {member.admissionId}
            </b>
            {member.ptPlans.length ? (
              <p>Already assigned</p>
            ) : (
              <Target member={member} />
            )}
          </div>
        ))}
        {q && !matches.length ? "Member not found" : null}
      </details>
      <h2>Today · {plans.length} PT members</h2>
      {plans.map((p) => {
        const pending = p.meals.some((m) => pendingJob(m.breakdown));
        const total = p.meals.reduce((a, b) => a + b.kcal, 0),
          t = p.targets[0];
        return (
          <Link
            key={p.id}
            className={card + " block"}
            href={"/staff/pt-diet?id=" + p.id}
          >
            <b>
              {p.member.fullName} · {p.member.admissionId} ›
            </b>
            <p className="text-sm text-white/70">{t.goal}</p>
            <p
              className={
                pending
                  ? "text-amber-300"
                  : !p.meals.length
                    ? "text-gray-400"
                    : total > t.kcal
                      ? "text-red-300"
                      : "text-amber-300"
              }
            >
              {total} / {t.kcal} kcal ·{" "}
              {pending
                ? "Partial · Calories pending"
                : !p.meals.length
                  ? "No meals"
                  : total > t.kcal
                    ? "Over target"
                    : "In progress"}
            </p>
          </Link>
        );
      })}
    </main>
  );
}

export const dynamic = "force-dynamic";
