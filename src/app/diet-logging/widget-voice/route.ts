import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/database/prisma";
import { mealVoiceEnabled } from "@/lib/meal-voice-enabled";
import { spokenItems } from "@/lib/meal-speech";
import { loggingAccess, calorieSnapshot } from "@/services/calorie-log";
import { available, extractFoods } from "@/services/pt-gemini";
import { save } from "../actions";
import { today } from "../dates";

export async function POST(request: Request) {
  if (!mealVoiceEnabled) return new Response(null, { status: 404 });
  const session = await getSession();
  const member = request.headers.get("x-zenith-member");
  if (!member || session?.role !== "MEMBER" || session.memberId !== member)
    return new Response(null, { status: 403 });
  const id = request.headers.get("x-zenith-meal");
  if (
    !id ||
    !z.string().uuid().safeParse(id).success ||
    request.headers.get("content-type") !== "audio/mp4" ||
    Number(request.headers.get("content-length")) > 3900000
  )
    return new Response(null, { status: 400 });
  const access = await loggingAccess(member);
  if (!access || !available(access.birthDate))
    return new Response(null, { status: 403 });
  const exists = async () =>
    !!(await prisma.ptMeal.findFirst({
      where: { id, planId: access.id },
      select: { id: true },
    }));
  const success = async () =>
    Response.json(
      {
        saved: true,
        nutrition: await calorieSnapshot(member).catch(() => null),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  if (await exists()) return success();
  const audio = await request.blob();
  if (!audio.size || audio.size > 3900000)
    return new Response(null, { status: 400 });
  const result = await extractFoods(
    new File([audio], "meal.m4a", { type: "audio/mp4" }),
    access.birthDate,
  ).catch(() => null);
  if (!result?.transcript.trim() || !result.items.length)
    return new Response(null, { status: 422 });
  const items = spokenItems(result.transcript) ?? result.items;
  const form = new FormData();
  form.set("recordingId", id);
  form.set("day", today());
  form.set("op", "meal");
  form.set("planId", access.id);
  form.set(
    "description",
    items.map((i) => i.quantity + " " + i.food).join(", "),
  );
  const outcome = await save("", form);
  if (outcome === "Saved" || (await exists())) return success();
  return new Response(null, { status: 422 });
}
