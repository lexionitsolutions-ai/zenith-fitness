import { prisma } from "@/lib/database/prisma";
import { expiryDeliveryId, membershipExpiryReminder } from "@/lib/notifications/membership-expiry";

export async function queueMembershipExpiryReminders(now = new Date(), dryRun = false) {
  const members = await prisma.member.findMany({
    where: { user: { isActive: true, role: "MEMBER", pushDevices: { some: { isActive: true, provider: "FCM", platform: { in: ["IOS", "ANDROID"] } } } } },
    select: {
      managementMemberId: true,
      memberships: { select: { startDate: true, endDate: true, category: true, managementMembershipId: true } },
      user: { select: { id: true, pushDevices: { where: { isActive: true, provider: "FCM", platform: { in: ["IOS", "ANDROID"] } }, select: { id: true, platform: true } } } },
    },
  });
  const deliveries = [];
  const milestones: Record<string, number> = { "5": 0, "3": 0, "1": 0 };
  const platforms = { IOS: 0, ANDROID: 0 };
  for (const member of members) {
    const reminder = membershipExpiryReminder(member, now);
    if (!reminder || !member.user) continue;
    milestones[String(reminder.days)]++;
    const expiry = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(reminder.endDate));
    for (const device of member.user.pushDevices) {
      if (device.platform === "IOS" || device.platform === "ANDROID") platforms[device.platform]++;
      deliveries.push({
        id: expiryDeliveryId(member.user.id, device.id, reminder.endDate, reminder.days),
        userId: member.user.id,
        pushDeviceId: device.id,
        provider: "FCM" as const,
        title: reminder.days === 1 ? "Your membership expires tomorrow" : `Your membership expires in ${reminder.days} days`,
        body: `Your Zenith Fitness membership ends on ${expiry}. Renew at the front desk to keep your training going.`,
        data: { type: "MEMBERSHIP_EXPIRY", endDate: reminder.endDate, daysBeforeExpiry: reminder.days },
      });
    }
  }
  const result = !dryRun && deliveries.length
    ? await prisma.notificationDelivery.createMany({ data: deliveries, skipDuplicates: true })
    : { count: 0 };
  return { eligibleMembers: Object.values(milestones).reduce((a, b) => a + b, 0), milestones, platforms, eligibleDevices: deliveries.length, queued: result.count, deliveryIds: deliveries.map(d => d.id) };
}
