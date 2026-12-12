import { authoritativeMemberships } from "@/lib/utils/management-memberships";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/database/prisma";
import { appDatabaseObject } from "@/lib/database/app-object";

type Cycle = { userId: string; name: string; admissionId: string | null; expiryDate: string };
type Summary = { days: string; sent: number; members: number; failed: number; pending: number; skipped: number };
export type ReminderDelivery = {
  id: string; days: number; status: string; platform: string | null; title: string;
  message: string | null; sentAt: string | null; createdAt: string; error: string | null;
};
export type RenewalReminderHistory = {
  rows: { userId: string; name: string; admissionId: string | null; expiryDate: string; renewed: boolean | null; deliveries: ReminderDelivery[] }[];
  summary: Summary[]; page: number; pageSize: number; total: number;
};

export async function getRenewalReminderHistory(search = "", page = 1, days?: number): Promise<RenewalReminderHistory> {
  const pageSize = 20;
  const term = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const scope = Prisma.sql`
    FROM ${appDatabaseObject("NotificationDelivery")} n
    JOIN ${appDatabaseObject("User")} u ON u.id = n."userId"
    LEFT JOIN ${appDatabaseObject("Member")} m ON m.id = u."memberId"
    WHERE n.data->>'type' = 'MEMBERSHIP_EXPIRY'
      AND ${days ? Prisma.sql`n.data->>'daysBeforeExpiry' = ${String(days)}` : Prisma.sql`TRUE`}
      AND n.data->>'daysBeforeExpiry' IN ('5','3','1')
      AND n.data->>'endDate' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      AND (${search} = '' OR m."fullName" ILIKE ${term} OR m."admissionId" ILIKE ${term} OR u."displayName" ILIKE ${term})`;
  const [cycles, summary, counts] = await Promise.all([
    prisma.$queryRaw<Cycle[]>(Prisma.sql`
      SELECT n."userId", COALESCE(m."fullName", u."displayName", 'Member') AS name,
        m."admissionId", n.data->>'endDate' AS "expiryDate"
      ${scope}
      GROUP BY n."userId", m."fullName", u."displayName", m."admissionId", n.data->>'endDate'
      ORDER BY MAX(n."createdAt") DESC, n."userId", n.data->>'endDate' DESC
      LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`),
    prisma.$queryRaw<Summary[]>(Prisma.sql`
      SELECT n.data->>'daysBeforeExpiry' AS days,
        COUNT(*) FILTER (WHERE n.status = 'SENT')::int AS sent,
        COUNT(DISTINCT n."userId") FILTER (WHERE n.status = 'SENT')::int AS members,
        COUNT(*) FILTER (WHERE n.status = 'FAILED')::int AS failed,
        COUNT(*) FILTER (WHERE n.status = 'PENDING')::int AS pending,
        COUNT(*) FILTER (WHERE n.status = 'SKIPPED')::int AS skipped
      ${scope} GROUP BY n.data->>'daysBeforeExpiry'`),
    prisma.$queryRaw<{ total: number }[]>(Prisma.sql`SELECT COUNT(DISTINCT (n."userId", n.data->>'endDate'))::int AS total ${scope}`),
  ]);
  if (!cycles.length) return { rows: [], summary, page, pageSize, total: counts[0]?.total ?? 0 };
  const users = await prisma.user.findMany({
    where: { id: { in: cycles.map(cycle => cycle.userId) } },
    select: { id: true, member: { select: {
      managementMemberId: true,
      memberships: { select: { managementMembershipId: true, startDate: true, endDate: true, category: true } },
    } } },
  });
  const members = new Map(users.map(user => [user.id, user.member]));
  function renewalStatus(cycle: Cycle) {
    const member = members.get(cycle.userId);
    if (!member) return null;
    const periods = authoritativeMemberships(member).filter(p => p.startDate && p.endDate && p.startDate <= p.endDate);
    const expiry = new Date(cycle.expiryDate);
    const category = (value: string | null) => value?.trim().toLowerCase() ?? "";
    // A reminder stores the expiry but no plan identifier. Avoid guessing when ambiguous.
    const original = periods.filter(p => p.endDate!.getTime() === expiry.getTime());
    const types = new Set(original.map(p => category(p.category)));
    if (types.size !== 1) return null;
    return periods.some(p => types.has(category(p.category)) && p.endDate! > expiry);
  }
  const deliveries = await prisma.notificationDelivery.findMany({
    where: { AND: [{ data: { path: ["type"], equals: "MEMBERSHIP_EXPIRY" } }, {
      OR: cycles.map(cycle => ({ userId: cycle.userId, data: { path: ["endDate"], equals: cycle.expiryDate } })),
    }] },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: { id: true, userId: true, pushDeviceId: true, status: true, title: true, body: true, data: true, sentAt: true, createdAt: true, errorMessage: true },
  });
  const devices = await prisma.pushDevice.findMany({ where: { id: { in: deliveries.flatMap(row => row.pushDeviceId ? [row.pushDeviceId] : []) } }, select: { id: true, platform: true } });
  const platforms = new Map(devices.map(device => [device.id, device.platform]));
  return {
    rows: cycles.map(cycle => ({ ...cycle, renewed: renewalStatus(cycle), deliveries: deliveries.flatMap(row => {
      const data = row.data as { endDate?: string; daysBeforeExpiry?: number } | null;
      if (days && Number(data?.daysBeforeExpiry) !== days) return [];
      if (row.userId !== cycle.userId || data?.endDate !== cycle.expiryDate || ![5,3,1].includes(Number(data.daysBeforeExpiry))) return [];
      return [{ id: row.id, days: Number(data.daysBeforeExpiry), status: row.status, platform: platforms.get(row.pushDeviceId ?? "") ?? null,
        title: row.title, message: row.body, sentAt: row.sentAt?.toISOString() ?? null, createdAt: row.createdAt.toISOString(), error: row.errorMessage }];
    }) })),
    summary, page, pageSize, total: counts[0]?.total ?? 0,
  };
}
