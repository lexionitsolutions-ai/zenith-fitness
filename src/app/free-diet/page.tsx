"use client";
import { signInInquiry } from "@/app/diet-consultation/actions";
import { useState } from "react";
import { DietConsultationForm } from "@/components/diet/diet-consultation-form";

export default function FreeDiet() {
  const [profile, setProfile] = useState<{
    fullName: string;
    mobileNumber: string;
    area: string;
  }>();
  return (
    <main className="safe-bottom mx-auto max-w-2xl space-y-5 px-5 pt-16">
      <a href="/login" className="text-sm text-amber-200">
        ← Back to sign in
      </a>
      <p className="text-xs font-bold uppercase tracking-widest text-amber-200">
        Get Free Diet Plan · Kolhapur
      </p>
      <h1 className="text-3xl font-black">
        {profile ? "Diet consultation" : "Register"}
      </h1>
      {profile ? (
        <DietConsultationForm
          inquiry
          prefill={{ ...profile, gender: null, medicalHistory: null }}
        />
      ) : (
        <>
          <form
            className="space-y-5 rounded-3xl border border-white/10 bg-white/5 p-5 [&_input]:mt-2 [&_input]:block [&_input]:w-full [&_input]:rounded-xl [&_input]:border [&_input]:border-white/15 [&_input]:bg-black/20 [&_input]:p-3 [&_label]:block"
            onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              setProfile({
                fullName: String(fields.get("name")).trim(),
                mobileNumber: String(fields.get("phone")),
                area: String(fields.get("area")).trim(),
              });
              window.scrollTo(0, 0);
            }}
          >
            <label>
              Full name
              <input
                name="name"
                autoComplete="name"
                required
                pattern=".*\S.*\S.*"
                maxLength={120}
              />
            </label>
            <label>
              Contact number
              <input
                name="phone"
                type="tel"
                autoComplete="tel-national"
                required
                pattern="[6-9][0-9]{9}"
                placeholder="10-digit mobile number"
              />
            </label>
            <label>
              Area in Kolhapur
              <input
                name="area"
                required
                pattern=".*\S.*"
                maxLength={150}
                placeholder="e.g. Tarabai Park"
              />
            </label>
            <button className="w-full rounded-xl bg-zenith-500 p-4 font-bold text-black">
              Continue to diet form →
            </button>
          </form>
          <ReturningInquiry />
        </>
      )}
    </main>
  );
}

function ReturningInquiry() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-4 rounded-3xl border border-zenith-400/30 bg-zenith-500/5 p-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setBusy(true);
        setError("");
        try {
          const result = await signInInquiry(data);
          if (!result.error) {
            window.location.replace("/dashboard");
            return;
          }
          setError(result.error);
        } catch {
          setError("Unable to sign in. Please try again.");
        }
        setBusy(false);
      }}
    >
      <h2 className="text-xl font-bold">Already registered?</h2>
      <p className="text-sm text-white/70">
        Use the same app or browser where you submitted your diet form.
      </p>
      <label className="block">
        Registered mobile number
        <input
          name="mobile"
          type="tel"
          autoComplete="tel-national"
          required
          pattern="[6-9][0-9]{9}"
          placeholder="10-digit mobile number"
          className="mt-2 block w-full rounded-xl border border-white/15 bg-black/20 p-3"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-200">
          {error}
        </p>
      )}
      <button
        disabled={busy}
        className="w-full rounded-xl border border-zenith-400/60 p-3 font-bold text-zenith-300 disabled:opacity-60"
      >
        {busy ? "Signing in..." : "Sign in with mobile number"}
      </button>
    </form>
  );
}
