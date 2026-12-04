import { getSession } from "@/lib/auth/session";
import { getDailyVisitStreakStatus } from "@/services/points.service";
import { getSteps } from "@/services/steps.service";
import { AppError, apiError } from "@/lib/errors";
export const dynamic = "force-dynamic";
export async function GET() {
 try {
  const session = await getSession();
  if (!session?.memberId || session.role !== "MEMBER") throw new AppError("UNAUTHORIZED", "Member login required.", 401);
  const [streak, steps] = await Promise.all([getDailyVisitStreakStatus(session.memberId), getSteps(session.memberId)]);
  return Response.json({success:true,data:{memberId:session.memberId,streak:streak.currentStreak,streakExpiresAt:streak.streakExpiresAt,steps:steps.steps,businessDate:steps.businessDate,updatedAt:new Date().toISOString()}},{headers:{"Cache-Control":"private, no-store"}});
 } catch(error) { return apiError(error); }
}
