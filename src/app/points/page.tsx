import { getSession } from "@/lib/auth/session";
import { getMemberPoints } from "@/services/points.service";
import { redirect } from "next/navigation";
import { PointsView } from "@/components/dashboard/points-view";
import { MemberBottomNav } from "@/components/layout/member-bottom-nav";
import { ZenithLogo } from "@/components/brand/zenith-logo";

export default async function Page() {
  const session = await getSession();
  if (!session) redirect("/login");
  return <>
    <div className="app-topbar border-b border-white/10"><div className="safe-x mx-auto flex max-w-3xl items-center px-4 py-3"><ZenithLogo compact /></div></div>
    {session.memberId ? <PointsView data={await getMemberPoints(session.memberId)} /> :
      <main className="mx-auto min-h-dvh max-w-3xl px-5 py-10">
        <h1 className="text-3xl font-black">Zenith Rewards</h1>
        <p className="mt-4 text-white/60">Your attendance QR and rewards become available after your membership is activated.</p>
      </main>}
    <MemberBottomNav active="points" />
  </>;
}