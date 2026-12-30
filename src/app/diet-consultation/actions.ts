"use server";
import { intake } from "@/services/calorie-log";
import { today } from "@/app/diet-logging/dates";
import { Prisma } from "@prisma/client";
import {
  rememberInquiryDevice,
  recognizesInquiryDevice,
} from "@/lib/auth/inquiry-device";
import bcrypt from "bcryptjs";
import { createSession } from "@/lib/auth/session";
import { normalizeIndianMobile } from "@/lib/utils/normalization";
import { sendPendingNotifications } from "@/services/notification.service";
import { GOOGLE_APPS_SCRIPT_URL } from "@/lib/diet-export";
import { after } from "next/server";
import { requireActiveRole } from "@/lib/auth/authorize";
import { prisma } from "@/lib/database/prisma";
import { consultationProfile, pendingRequest } from "@/services/diet-request";
import { preparePlan, planError } from "@/lib/diet-plan";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
function refresh() {
  for (const path of [
    "/dashboard",
    "/staff/pt-diet",
    "/diet-consultation",
    "/diet-logging",
    "/admin/diet-plan",
  ])
    revalidatePath(path);
}
function scheduleDietExport(answers: Record<string, string>) {
  after(async () => {
    try {
      const response = await fetch(GOOGLE_APPS_SCRIPT_URL, {
        method: "POST",
        body: new URLSearchParams(answers),
        signal: AbortSignal.timeout(20000),
      });
      // Apps Script can report a failed append in an HTTP 200 response.
      if (!response.ok || (await response.json())?.success !== true)
        console.error("Free diet Sheets export rejected", response.status);
    } catch {
      console.error("Free diet Sheets export failed");
    }
  });
}

export async function requestDiet(data: FormData) {
  const { memberId } = await requireActiveRole(["MEMBER"]);
  if (!memberId || !(await consultationProfile(memberId))?.eligible)
    return { error: "An active membership or PT assignment is required." };
  data.delete("password");
  const result = validateAnswers(data);
  if (!result.answers) return { error: result.error };
  const { answers } = result;
  const inserted =
    await prisma.$executeRaw`INSERT INTO zenith_app."DietConsultation" ("memberId",answers) VALUES (${memberId}::uuid,${JSON.stringify(answers)}::jsonb) ON CONFLICT ("memberId") WHERE "sentAt" IS NULL DO NOTHING`;
  if (inserted === 1) scheduleDietExport(answers);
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
  const delivery = await prisma.$transaction(async (tx) => {
    const changed =
      await tx.$executeRaw`UPDATE zenith_app."DietConsultation" d SET plan=${prepared.text},"sentAt"=NOW(),"sentBy"=${userId}::uuid FROM zenith_app."Member" m WHERE d.id=${request.id}::uuid AND d."sentAt" IS NULL AND d."memberId"=m.id AND m."admissionId"=${request.admissionId}`;
    if (!changed) return null;
    const kcal = intake(prepared.text);
    if (kcal) {
      const log = await tx.ptPlan.findFirst({
        where: {
          endedAt: null,
          trainerId: { not: null },
          member: { admissionId: request.admissionId },
        },
        select: { id: true, targets: { orderBy: { day: "desc" }, take: 1 } },
      });
      if (log) {
        const day = today();
        await tx.ptTarget.upsert({
          where: { planId_day: { planId: log.id, day } },
          create: {
            planId: log.id,
            day,
            kcal,
            goal: log.targets[0]?.goal ?? "Diet plan",
          },
          update: { kcal },
        });
      }
    }
    const device = await tx.pushDevice.findFirst({
      where: {
        isActive: true,
        provider: "FCM",
        platform: { in: ["IOS", "ANDROID"] },
        user: {
          isActive: true,
          role: "MEMBER",
          member: { admissionId: request.admissionId },
        },
      },
      orderBy: [{ lastSeenAt: "desc" }, { id: "asc" }],
      select: { id: true, userId: true },
    });
    if (!device) return "";
    const id = crypto.randomUUID();
    await tx.notificationDelivery.create({
      data: {
        id,
        userId: device.userId,
        pushDeviceId: device.id,
        provider: "FCM",
        status: "PENDING",
        title: "Your diet plan is ready",
        body:
          "Hey " +
          request.fullName +
          ", open Diet / PT to view your plan or download the PDF.",
        data: { type: "DIET_READY", url: "/diet-consultation#my-plan" },
      },
    });
    return id;
  });
  if (delivery)
    after(async () => {
      try {
        await sendPendingNotifications(1, [delivery]);
      } catch {
        console.error("Diet notification queued for retry");
      }
    });
  if (delivery === null)
    return "This request changed. Refresh the queue before sending.";
  refresh();
  redirect("/admin/diet-plan?sent=1");
}

function validateAnswers(data: FormData) {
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
  return { answers };
}

export async function registerInquiry(data: FormData) {
  data.delete("password");
  const { answers, error } = validateAnswers(data);
  if (!answers) return { error };
  const { fullName, area, gender, mobileNumber } = answers;
  const mobile = normalizeIndianMobile(mobileNumber);
  if (!mobile || !/^[6-9]\d{9}$/.test(mobileNumber))
    return { error: "Enter a valid 10-digit mobile number." };
  if (
    fullName.length < 2 ||
    fullName.length > 120 ||
    !area ||
    area.length > 150
  )
    return { error: "Check your name and area in Kolhapur." };
  const duplicate = {
    error:
      "This number is already registered. Sign in or contact Zenith Fitness for help.",
  };
  if (
    (await prisma.appLoginAlias.findUnique({
      where: { mobileNumber: mobile },
    })) ||
    (await prisma.member.findFirst({ where: { mobileNumber: mobile } })) ||
    (await prisma.user.findUnique({ where: { mobileNumber: mobile } }))
  )
    return duplicate;
  const pinHash = await bcrypt.hash(crypto.randomUUID(), 12);
  try {
    const user = await prisma.$transaction(async (tx) => {
      // The existing unique admission column requires a value. Reuse the internal
      // profile key outside the gym admission namespace. Never allocate a gym number.
      const profileKey = crypto.randomUUID();
      const account = await tx.user.create({
        data: {
          mobileNumber: mobile,
          displayName: fullName,
          pinHash,
          role: "MEMBER",
          member: {
            create: {
              id: profileKey,
              fullName,
              mobileNumber: mobile,
              address: area,
              gender,
              admissionId: "inquiry:" + profileKey,
              qrCodeActive: false,
              sourceSheet: "Free diet inquiry",
            },
          },
        },
      });
      await tx.$executeRaw`INSERT INTO zenith_app."DietConsultation" ("memberId", answers) VALUES (${account.memberId}::uuid, ${JSON.stringify(answers)}::jsonb)`;
      return account;
    });
    scheduleDietExport(answers);
    await rememberInquiryDevice(user);
    await createSession({
      userId: user.id,
      memberId: user.memberId,
      role: "MEMBER",
      onboardingRequired: false,
    });
    return { error: "" };
  } catch (cause) {
    if (
      cause instanceof Prisma.PrismaClientKnownRequestError &&
      cause.code === "P2002"
    )
      return duplicate;
    throw cause;
  }
}

export async function signInInquiry(data: FormData) {
  const mobileNumber = normalizeIndianMobile(data.get("mobile"));
  if (!mobileNumber)
    return { error: "Enter your registered 10-digit mobile number." };
  const account = await prisma.user.findUnique({
    where: { mobileNumber },
    select: {
      id: true,
      memberId: true,
      mobileNumber: true,
      pinHash: true,
      role: true,
      isActive: true,
      mustChangePassword: true,
      lockedUntil: true,
      member: { select: { admissionId: true } },
    },
  });
  if (
    !account ||
    !account.isActive ||
    account.role !== "MEMBER" ||
    !account.memberId ||
    !account.member?.admissionId.startsWith("inquiry:") ||
    account.mustChangePassword ||
    (account.lockedUntil && account.lockedUntil > new Date()) ||
    !(await recognizesInquiryDevice(account))
  )
    return {
      error:
        "Check your number and use the app or browser where you registered. For access on a new device, call Zenith Fitness at 9272112745.",
    };
  await prisma.user.update({
    where: { id: account.id },
    data: { lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null },
  });
  await rememberInquiryDevice(account);
  await createSession({
    userId: account.id,
    memberId: account.memberId,
    role: "MEMBER",
    onboardingRequired: false,
  });
  return { error: "" };
}
