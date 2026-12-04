import { createHash } from "node:crypto";
import { authoritativeMemberships } from "@/lib/utils/management-memberships";
import { calculateMembershipStatus, daysBetween } from "@/lib/utils/status";

type Period = {
  startDate: Date | null;
  endDate: Date | null;
  category: string | null;
  managementMembershipId?: string | null;
};

export function membershipExpiryReminder(
  member: { managementMemberId?: string | null; memberships: Period[] },
  now = new Date(),
) {
  const periods = authoritativeMemberships(member);
  // Match the membership displayed on the dashboard, including canonical periods.
  const current = periods.filter(p => calculateMembershipStatus(p.startDate, p.endDate, now) === "ACTIVE")
    .sort((a, b) => b.endDate!.getTime() - a.endDate!.getTime())[0];
  if (!current?.endDate) return null;
  const days = daysBetween(now, current.endDate);
  if (![5, 3, 1].includes(days)) return null;

  const nextDay = new Date(current.endDate.getTime() + 86_400_000);
  const category = (value: string | null) => value?.trim().toLowerCase() ?? "";
  const renewed = periods.some(p => p !== current && p.startDate && p.endDate
    && p.startDate <= nextDay && p.endDate > current.endDate!
    && p.startDate <= p.endDate && category(p.category) === category(current.category));
  if (renewed) return null;
  return { days, endDate: current.endDate.toISOString().slice(0, 10) };
}

export function expiryDeliveryId(userId: string, deviceId: string, endDate: string, days: number) {
  // Deterministic UUID: the existing primary key prevents repeat cron invocations
  // from creating the same reminder for the same device and expiry milestone.
  const hex = createHash("sha256").update(JSON.stringify(["membership-expiry", userId, deviceId, endDate, days])).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
