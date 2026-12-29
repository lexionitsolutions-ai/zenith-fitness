import { memberPlan } from "@/services/diet-request";
import { PlanCard } from "@/components/diet/plan-card";
import { parsePlan } from "@/lib/diet-plan";

import { MemberPageLoading } from "@/components/layout/member-page-loading";
import { Suspense } from "react";
import { getDashboardAnnouncements } from "@/services/announcement.service";
import { getDashboard } from "@/services/dashboard.service";
import { getSession } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { redirect } from "next/navigation";
import { Dashboard } from "@/components/dashboard/dashboard";
import { AnnouncementWindow } from "@/components/dashboard/announcement-window";
import { MemberBottomNav } from "@/components/layout/member-bottom-nav";
import { ZenithLogo } from "@/components/brand/zenith-logo";
import { MembershipRefresh } from "@/components/dashboard/membership-refresh";
import { purchaseOverview } from "@/services/membership-purchase.service";
import { GuestDashboardLoader } from "@/components/membership/guest-dashboard-loader";

async function Notices() {
  // Promotional images must not delay membership details or navigation.
  try {
    return <AnnouncementWindow data={await getDashboardAnnouncements()} />;
  } catch (error) {
    console.error("Unable to load dashboard announcements", error);
    return null;
  }
}

async function HomeDiet({
  memberId,
  name,
}: {
  memberId: string;
  name: string;
}) {
  const { plan, pending } = await memberPlan(memberId);
  const message = encodeURIComponent(
    "Hey Zenith Fitness, I am " +
      name +
      ". I have submitted my diet form. Please send me my diet plan when it is ready.",
  );
  return (
    <section className="min-w-0 space-y-4 rounded-3xl border border-zenith-400/30 bg-white/5 p-4 lg:col-span-3">
      {pending && (
        <div role="status">
          <h2 className="text-xl font-bold">Diet request received</h2>
          <p className="mt-2 text-white/75">
            Your free diet plan will be ready in 2–3 days. You will find it here
            and in Diet / PT.
          </p>
          <a
            className="mt-4 block rounded-xl bg-zenith-500 p-3 text-center font-bold text-black"
            href={"https://wa.me/919272112745?text=" + message}
            target="_blank"
            rel="noopener noreferrer"
          >
            Message Zenith Fitness on WhatsApp
          </a>
          <p className="mt-2 text-xs text-white/60">
            Tap Send in WhatsApp to confirm your request with our team.
          </p>
        </div>
      )}
      {plan && (
        <>
          <h2 role="status" className="text-xl font-bold">
            Your diet plan is ready
          </h2>
          <PlanCard plan={parsePlan(plan)} />
        </>
      )}
    </section>
  );
}

async function MemberDashboard({ memberId }: { memberId: string }) {
  try {
    const data = await getDashboard(memberId);
    return (
      <div className="member-dashboard">
        <Dashboard
          data={data}
          diet={
            data.member.inquiry && (
              <HomeDiet memberId={memberId} name={data.member.name} />
            )
          }
        />
      </div>
    );
  } catch (error) {
    if (error instanceof AppError && error.code === "MEMBER_NOT_FOUND")
      redirect("/api/auth/logout?next=/login");
    throw error;
  }
}

function DashboardPlaceholder() {
  return (
    <div
      role="status"
      aria-label="Loading membership"
      className="mx-auto max-w-5xl space-y-4 px-5 py-8 motion-safe:animate-pulse"
    >
      <div className="h-48 rounded-3xl bg-white/5" />
      <div className="h-28 rounded-3xl bg-white/5" />
    </div>
  );
}

async function Guest({ userId }: { userId: string }) {
  return <GuestDashboardLoader data={await purchaseOverview(userId)} />;
}

export default async function Page() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.memberId && session.role !== "MEMBER") redirect("/login");

  if (!session.memberId)
    return (
      <>
        <Suspense fallback={null}>
          <Notices />
        </Suspense>
        <Suspense
          fallback={<MemberPageLoading active="home" title="Your membership" />}
        >
          <Guest userId={session.userId} />
        </Suspense>
      </>
    );

  return (
    <>
      <MembershipRefresh />
      <div className="app-topbar border-b border-white/10">
        <div className="safe-x mx-auto flex max-w-5xl items-center px-4 py-3 sm:px-8">
          <ZenithLogo compact />
        </div>
      </div>
      <Suspense fallback={null}>
        <Notices />
      </Suspense>
      <Suspense fallback={<DashboardPlaceholder />}>
        <MemberDashboard memberId={session.memberId} />
      </Suspense>
      <MemberBottomNav active="home" />
    </>
  );
}
