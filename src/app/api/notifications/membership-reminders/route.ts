import { AppError, apiError } from "@/lib/errors";
import { queueMembershipExpiryReminders } from "@/services/membership-reminder.service";
import { sendPendingNotifications, verifyPushConfiguration } from "@/services/notification.service";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
      throw new AppError("UNAUTHORIZED", "Membership reminder access denied.", 401);
    }
    const dryRun = new URL(req.url).searchParams.get("dryRun") === "1";
    if (!dryRun) await verifyPushConfiguration();
    const { deliveryIds, ...summary } = await queueMembershipExpiryReminders(new Date(), dryRun);
    const delivery = { sent: 0, failed: 0, skipped: 0 };
    if (!dryRun) {
      // Only send today's eligible expiry reminders, never unrelated queued messages.
      const deadline = Date.now() + 230_000;
      while (deliveryIds.length && Date.now() < deadline) {
        const batch = await sendPendingNotifications(100, deliveryIds);
        delivery.sent += batch.sent; delivery.failed += batch.failed; delivery.skipped += batch.skipped;
        if (!batch.scanned) break;
      }
    }
    return Response.json({ success: true, data: { dryRun, ...summary, delivery } });
  } catch (error) {
    return apiError(error);
  }
}
