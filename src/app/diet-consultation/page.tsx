import { ZenithLogo } from "@/components/brand/zenith-logo";
import { DietConsultationForm } from "@/components/diet/diet-consultation-form";
import { PlanCard } from "@/components/diet/plan-card";
import { MemberBottomNav } from "@/components/layout/member-bottom-nav";
import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { consultationProfile, memberPlan } from "@/services/diet-request";
import { parsePlan } from "@/lib/diet-plan";
import { Diet } from "../diet-logging/view";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ day?: string }>;
}) {
  const session = await getSession();
  if (!session || session.role !== "MEMBER") redirect("/login");
  if (!session.memberId) redirect("/membership");
  const [profile, record, { day }] = await Promise.all([
    consultationProfile(session.memberId),
    memberPlan(session.memberId),
    searchParams,
  ]);
  if (!profile) redirect("/membership");
  const { member, eligible, active } = profile;
  return (
    <>
      <div className="app-topbar border-b border-white/10">
        <div className="safe-x mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <ZenithLogo compact />
          <span className="text-sm font-bold text-amber-200">Diet / PT</span>
        </div>
      </div>
      <main className="safe-bottom native-scroll mx-auto min-h-dvh max-w-3xl space-y-7 px-4 pt-5">
        {active && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-black">Diet Logging</h1>
              {record.plan && (
                <a className="text-sm text-amber-200" href="#my-plan">
                  My plan ↓
                </a>
              )}
            </div>
            <Diet where={{ memberId: session.memberId }} day={day} plan={record.plan ? parsePlan(record.plan) : undefined} />
          </section>
        )}
        {!active && record.plan && (
          <div className="scroll-mt-24" id="my-plan">
            <p role="status" className="mb-3 font-bold text-amber-200">Your diet plan is ready</p>
            <PlanCard plan={parsePlan(record.plan)} />
          </div>
        )}
        <section className="space-y-4">
          <h2 className="text-2xl font-bold">Consultations</h2>
          <DietConsultationForm
            completedInquiry={!!record.plan && member.admissionId.startsWith("inquiry:")}
            pending={record.pending}
            eligible={eligible}
            prefill={{
              fullName: member.fullName,
              mobileNumber: member.mobileNumber,
              gender: member.gender,
              medicalHistory: member.medicalHistory,
            }}
          />
        </section>
      </main>
      <MemberBottomNav active={active ? "logging" : "diet"} />
    </>
  );
}

export const dynamic = "force-dynamic";
