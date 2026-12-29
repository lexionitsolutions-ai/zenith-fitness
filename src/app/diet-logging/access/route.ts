import { getSession } from "@/lib/auth/session";
import { consultationProfile } from "@/services/diet-request";
export async function GET() {
  const s = await getSession();
  const active =
    s?.role === "MEMBER" &&
    s.memberId &&
    (await consultationProfile(s.memberId))?.active;
  return Response.json(Boolean(active), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export const dynamic = "force-dynamic";
