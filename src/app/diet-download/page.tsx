import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { DownloadPlan } from "@/components/diet/download-plan";
import { getSession } from "@/lib/auth/session";
import { parsePlan } from "@/lib/diet-plan";
import { memberPlan } from "@/services/diet-request";

export const dynamic = "force-dynamic";

export default async function DietDownload() {
  const session = await getSession();
  if (session?.onboardingRequired) redirect("/onboarding");
  if (session && (session.role !== "MEMBER" || !session.memberId)) redirect("/");
  const record = session?.memberId ? await memberPlan(session.memberId) : null;
  return (
    <main className="safe-x mx-auto max-w-md space-y-5 px-5 py-16">
      <h1 className="text-2xl font-bold">Download your diet plan</h1>
      {!session ? (
        <>
          <p>Sign in to Zenith Fitness to download your private PDF.</p>
          <LoginForm dietDownload />
        </>
      ) : record?.plan ? (
        <DownloadPlan plan={parsePlan(record.plan)} browserOnly />
      ) : <p>No diet plan is available for this account yet.</p>}
    </main>
  );
}
