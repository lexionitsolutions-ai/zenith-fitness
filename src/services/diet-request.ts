import { prisma } from "@/lib/database/prisma";
import { authoritativeMemberships } from "@/lib/utils/management-memberships";
import { calculateMembershipStatus } from "@/lib/utils/status";

export async function consultationProfile(memberId: string) {
  const member = await prisma.member.findUnique({
    where: { id: memberId },
    select: {
      fullName: true,
      admissionId: true,
      mobileNumber: true,
      gender: true,
      birthDate: true,
      medicalHistory: true,
      managementMemberId: true,
      memberships: {
        select: {
          managementMembershipId: true,
          startDate: true,
          endDate: true,
        },
      },
      ptPlans: {
        where: { endedAt: null, trainerId: { not: null } },
        select: { id: true },
        take: 1,
      },
    },
  });
  if (!member) return null;
  const pt = !!member.ptPlans.length;
  const active = authoritativeMemberships(member).some(
    (m) => calculateMembershipStatus(m.startDate, m.endDate) === "ACTIVE",
  );
  return { member, eligible: active || pt, active, pt };
}
export type RequestRow = {
  id: string;
  createdAt: Date;
  fullName: string;
  admissionId: string;
  answers: Record<string, string>;
};
export async function pendingRequests() {
  return prisma.$queryRaw<
    Omit<RequestRow, "answers">[]
  >`SELECT d.id,d."createdAt",m."fullName",m."admissionId" FROM zenith_app."DietConsultation" d JOIN zenith_app."Member" m ON m.id=d."memberId" WHERE d."sentAt" IS NULL ORDER BY d."createdAt"`;
}
export async function pendingRequest(id: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return null;
  const [request] = await prisma.$queryRaw<
    RequestRow[]
  >`SELECT d.id,d."createdAt",m."fullName",m."admissionId",d.answers FROM zenith_app."DietConsultation" d JOIN zenith_app."Member" m ON m.id=d."memberId" WHERE d.id=${id}::uuid AND d."sentAt" IS NULL`;
  return request;
}
export async function memberPlan(memberId: string) {
  const [state] = await prisma.$queryRaw<
    { pending: boolean; plan: string | null }[]
  >`SELECT EXISTS(SELECT 1 FROM zenith_app."DietConsultation" WHERE "memberId"=${memberId}::uuid AND "sentAt" IS NULL) pending, (SELECT plan FROM zenith_app."DietConsultation" WHERE "memberId"=${memberId}::uuid AND "sentAt" IS NOT NULL ORDER BY "sentAt" DESC LIMIT 1) plan`;
  return state;
}
