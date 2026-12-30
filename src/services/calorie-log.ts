import { available } from "./pt-gemini";
import { macroTotals } from "./meal-macros";
import { prisma } from "@/lib/database/prisma";
import { consultationProfile, memberPlan } from "./diet-request";
import { parsePlan } from "@/lib/diet-plan";
import { today } from "@/app/diet-logging/dates";
import { pendingJob, readable } from "./pt-pending";

export function intake(text: string | null) {
  const value =
    text &&
    parsePlan(text)
      .target.replace(/,/g, "")
      .match(/^([0-9]+)(?:\.0+)?\s*kcal$/i);
  const kcal = value ? Number(value[1]) : 0;
  return kcal > 0 && kcal <= 20000 ? kcal : 0;
}
export async function loggingAccess(memberId: string) {
  const profile = await consultationProfile(memberId);
  if (!profile?.active || profile.member.admissionId.startsWith("inquiry:"))
    return null;
  const pt = profile.member.ptPlans[0];
  const { plan } = await memberPlan(memberId);
  return {
    id: pt?.id ?? memberId,
    pt: !!pt,
    kcal: intake(plan),
    macros: plan ? parsePlan(plan).macros : [],
    birthDate: profile.member.birthDate,
  };
}
export async function calorieSnapshot(memberId: string) {
  const access = await loggingAccess(memberId);
  if (!access) return null;
  const day = today();
  const log = await prisma.ptPlan.findFirst({
    where: { memberId, id: access.id, endedAt: null },
    select: {
      targets: {
        where: { day: { lte: day } },
        orderBy: { day: "desc" },
        take: 1,
      },
      meals: { where: { day }, select: { kcal: true, breakdown: true } },
    },
  });
  const meals = log?.meals ?? [];
  const { values, partial } = macroTotals(
    meals.map((m) => readable(m.breakdown)),
  );
  return {
    voiceEligible: available(access.birthDate),
    macroGrams: values.map((value, i) => {
      const target = access.macros[i]?.[1]
        ?.replace(/\s*(?:grams?|gm|g)\b/gi, "")
        .trim();
      const amount = value == null ? "-" : String(Math.round(value));
      return target ? amount + "/" + target : amount;
    }),
    macrosPartial: partial,
    calories: meals.reduce((sum, m) => sum + m.kcal, 0),
    calorieTarget: access.kcal || (access.pt ? log?.targets[0]?.kcal : 0) || 0,
    caloriesPending: meals.some((m) => !!pendingJob(m.breakdown)),
    calorieDate: day,
  };
}
