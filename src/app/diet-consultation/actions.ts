"use server";
import { requireActiveRole } from "@/lib/auth/authorize";
import { prisma } from "@/lib/database/prisma";
import { consultationProfile, pendingRequest } from "@/services/diet-request";
import { preparePlan, planError } from "@/lib/diet-plan";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
function refresh() {
  for (const path of [
    "/diet-consultation",
    "/diet-logging",
    "/admin/diet-plan",
  ])
    revalidatePath(path);
}
export async function requestDiet(data: FormData) {
  const { memberId } = await requireActiveRole(["MEMBER"]);
  if (!memberId || !(await consultationProfile(memberId))?.eligible)
    return { error: "An active membership or PT assignment is required." };
  const parsed = z
    .record(z.string().regex(/^[a-zA-Z]{1,60}$/), z.string().trim().max(3000))
    .safeParse(Object.fromEntries(data));
  if (!parsed.success || Object.keys(parsed.data).length > 60)
    return {
      error: "Check the form and limit each answer to 3,000 characters.",
    };
  const answers = parsed.data;
  if (
    [
      "fullName",
      "mobileNumber",
      "age",
      "gender",
      "height",
      "currentWeight",
      "targetWeight",
      "goal",
      "goalTimeline",
      "activityLevel",
      "currentWorkout",
      "stressLevel",
      "dietType",
      "medicalHistory",
      "sugarIntake",
      "outsideFoodFrequency",
      "planType",
      "preferredCuisine",
      "budget",
      "mealFrequency",
    ].some((field) => !answers[field])
  )
    return { error: "Complete all required consultation fields." };
  const inserted =
    await prisma.$executeRaw`INSERT INTO zenith_app."DietConsultation" ("memberId",answers) VALUES (${memberId}::uuid,${JSON.stringify(answers)}::jsonb) ON CONFLICT ("memberId") WHERE "sentAt" IS NULL DO NOTHING`;
  refresh();
  return { created: inserted === 1 };
}
export async function sendDiet(_: string, form: FormData) {
  const { userId } = await requireActiveRole(["ADMIN"]);
  const request = await pendingRequest(String(form.get("id")));
  if (!request)
    return "This request has already been handled or is unavailable.";
  const text = String(form.get("plan") || "").trim();
  if (!text || text.length > 80000)
    return "Paste a plan of up to 80,000 characters.";
  const prepared = preparePlan(text, request.admissionId);
  const error = planError(prepared.plan, request.fullName);
  if (error) return error;
  if (form.get("verified") !== "yes")
    return "Confirm the recipient before sending.";
  const changed =
    await prisma.$executeRaw`UPDATE zenith_app."DietConsultation" d SET plan=${prepared.text},"sentAt"=NOW(),"sentBy"=${userId}::uuid FROM zenith_app."Member" m WHERE d.id=${request.id}::uuid AND d."sentAt" IS NULL AND d."memberId"=m.id AND m."admissionId"=${request.admissionId}`;
  if (!changed)
    return "This request changed. Refresh the queue before sending.";
  refresh();
  redirect("/admin/diet-plan?sent=1");
}
