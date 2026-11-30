"use client";

import { useRef, useState } from "react";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import { unregisterPushNotifications } from "@/components/notifications/push-notification-registration";
import { stopStepTracking } from "@/lib/steps/native";

export function OnboardingBackButton() {
  const leaving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function backToLogin() {
    if (leaving.current) return;
    leaving.current = true;
    setBusy(true);
    setError("");
    try {
      await stopStepTracking().catch(() => {});
      await unregisterPushNotifications().catch(() => {});
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Unable to return to login. Please try again.");
      // A full navigation also discards cached details for the previous account.
      window.location.replace("/login");
    } catch {
      setError("Unable to return to login. Please try again.");
      leaving.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mb-5">
      <button
        type="button"
        data-swipe-back
        disabled={busy}
        onClick={backToLogin}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-semibold text-zenith-300 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-zenith-400 disabled:opacity-60"
      >
        {busy ? <LoaderCircle size={18} aria-hidden="true" className="animate-spin" /> : <ArrowLeft size={18} aria-hidden="true" />}
        {busy ? "Returning to login…" : "Back to login"}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-200">{error}</p>}
    </div>
  );
}
