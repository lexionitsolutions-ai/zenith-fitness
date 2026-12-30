"use server";
import { prisma as db } from "@/lib/database/prisma";
import { requireActiveRole } from "@/lib/auth/authorize";
import { loggingAccess } from "@/services/calorie-log";
import { customFoods } from "@/services/pt-custom";
import { after } from "next/server";
import { prepareMeal, pendingJob } from "@/services/pt-pending";
import { settleMeal } from "@/services/pt-worker";
import { today } from "./dates";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export async function save(_: string, f: FormData) {
  const actor = await requireActiveRole(["STAFF", "MEMBER"]);
  const day = today(),
    op = f.get("op"),
    planId = String(f.get("planId"));
  try {
    if (actor.role === "STAFF") {
      const trainerId = actor.userId;
      const where = { id: planId, trainerId, endedAt: null };
      if (op === "remove") {
        await db.ptPlan.update({ where, data: { endedAt: new Date() } });
      } else {
        const target = z
          .object({
            goal: z.enum(["Weight Loss", "Muscle Gain"]),
            kcal: z.coerce.number().int().positive().max(20000),
          })
          .safeParse(Object.fromEntries(f));
        if (!target.success)
          return "Select a goal and enter a positive whole calorie target.";
        if (op === "assign") {
          const admissionId = String(f.get("admissionId"));
          if (!/^(?:[A-Z]+-)?(?:\d{8}-)?\d{1,15}$/i.test(admissionId))
            return "Check member ID.";
          const member = await db.member.findUniqueOrThrow({
            where: { admissionId, id: String(f.get("memberId")) },
            select: { id: true },
          });
          await db.ptPlan.create({
            data: {
              trainerId,
              memberId: member.id,
              started: day,
              targets: { create: { day, ...target.data } },
            },
          });
        } else if (op === "update") {
          await db.ptPlan.update({
            where,
            data: {
              targets: {
                upsert: {
                  where: { planId_day: { planId, day } },
                  create: { day, ...target.data },
                  update: target.data,
                },
              },
            },
          });
        } else return "Invalid action.";
      }
    } else {
      if (!actor.memberId) return "Member access required.";
      const access = await loggingAccess(actor.memberId);
      if (!access || access.id !== planId)
        return "An active membership is required. Refresh your log.";
      const where = { id: planId, memberId: actor.memberId, endedAt: null };

      const id = String(f.get("mealId"));
      if (op === "delete") {
        await db.ptPlan.update({
          where,
          data: { meals: { delete: { id, day } } },
        });
      } else {
        if (op !== "meal" || f.get("day") !== day)
          return "Refresh to log today's meals.";
        const description = String(f.get("description") || "").trim();
        if (!description || description.length > 12000)
          return "Enter a meal up to 12,000 characters.";
        const recording = f.get("recordingId");
        if (
          recording !== null &&
          !z.string().uuid().safeParse(recording).success
        )
          return "Invalid recording.";
        const prepared = prepareMeal(
          description,
          await customFoods(description),
        );
        if (!prepared)
          return "Enter a food and a positive quantity in each row.";
        const data = { description, ...prepared };
        const pending = pendingJob(data.breakdown);
        // Private logs use the member UUID and never acquire a trainer.
        if (!access.pt)
          await db.ptPlan.upsert({
            where: { id: planId },
            update: {},
            create: { id: planId, memberId: actor.memberId, started: day },
          });
        if (access.kcal && !access.pt)
          await db.ptTarget.upsert({
            where: { planId_day: { planId, day } },
            create: { planId, day, kcal: access.kcal, goal: "Diet plan" },
            update: { kcal: access.kcal },
          });
        const saved = await db.ptPlan.update({
          select: {
            id: true,
            meals: pending
              ? {
                  where: { day, breakdown: data.breakdown },
                  select: { id: true },
                }
              : false,
          },
          where,
          data: {
            meals: f.has("mealId")
              ? { update: { where: { id, day }, data } }
              : {
                  create: {
                    ...data,
                    day,
                    ...(typeof recording === "string" ? { id: recording } : {}),
                  },
                },
          },
        });
        const mealId = pending && saved.meals?.[0]?.id;
        if (mealId) after(() => settleMeal(mealId, planId));
      }
    }
  } catch (e) {
    if ((e as { code?: string }).code === "P2002")
      return "This member already has a trainer.";
    return "Unable to save. Check your connection and refresh before retrying.";
  }
  revalidatePath("/dashboard");
  revalidatePath("/diet-consultation");
  revalidatePath("/diet-logging");
  revalidatePath("/staff/pt-diet");
  return "Saved";
}

export async function refreshEstimate(id: string, planId: string) {
  const actor = await requireActiveRole(["MEMBER", "STAFF"]);
  if (
    actor.role === "MEMBER" &&
    (!actor.memberId || (await loggingAccess(actor.memberId))?.id !== planId)
  )
    return;
  const owner =
    actor.role === "MEMBER"
      ? { memberId: actor.memberId! }
      : { trainerId: actor.userId };
  const plan = await db.ptPlan.findFirst({
    where: { id: planId, endedAt: null, ...owner },
    select: { id: true },
  });
  if (plan) await settleMeal(id, plan.id);
}
