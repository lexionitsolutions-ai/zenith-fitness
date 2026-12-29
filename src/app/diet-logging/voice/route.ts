import { mealVoiceEnabled } from "@/lib/meal-voice-enabled";
import { getSession } from "@/lib/auth/session";
import { loggingAccess } from "@/services/calorie-log";
import { extractFoods } from "@/services/pt-gemini";
import { spokenItems } from "@/lib/meal-speech";
export async function POST(request: Request) {
  if (!mealVoiceEnabled) return new Response(null, { status: 404 });
  const s = await getSession();
  if (s?.role !== "MEMBER" || !s.memberId)
    return new Response(null, { status: 403 });
  if (
    request.headers.get("x-zenith-voice") !== "1" ||
    Number(request.headers.get("content-length")) > 4000000
  )
    return new Response(null, { status: 400 });
  const access = await loggingAccess(s.memberId);
  if (!access) return new Response(null, { status: 403 });
  try {
    const input = (await request.formData()).get("input");
    if (typeof input === "string") {
      if (!input.trim() || input.length > 1500)
        return new Response(null, { status: 400 });
      const items = spokenItems(input);
      if (items) return Response.json({ items, transcript: input });
    } else if (
      !input ||
      !input.size ||
      input.size > 3900000 ||
      !/^audio\/(webm|mp4|mpeg|ogg|wav|aac)(;|$)/.test(input.type)
    )
      return new Response(null, { status: 400 });
    const result = await extractFoods(input, access.birthDate);
    if (result)
      return Response.json({
        ...result,
        items: spokenItems(result.transcript) ?? result.items,
      });
  } catch {}
  return new Response(null, { status: 422 });
}
