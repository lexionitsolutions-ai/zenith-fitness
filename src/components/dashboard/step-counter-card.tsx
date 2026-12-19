"use client";

import { ChevronDown, Footprints, MapPin, Plane, RefreshCw, Instagram } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { STEP_MILESTONES } from "@/lib/utils/step-rules";
import { supportsNativeSteps, nativeStepPlatform, stepPlatformCopy, ZenithSteps, type NativeStepState, type NativeStepPlatform } from "@/lib/steps/native";
import { StepStoryDialog } from "./step-story-dialog";
import type { StepAchievement } from "@/lib/steps/achievement-story";

type Data = Awaited<ReturnType<typeof import("@/services/steps.service").getSteps>>;

export function StepCounterCard({ memberName }: { memberName: string }) {
  const [expanded, setExpanded] = useState(false);
  const revision = useRef(0);
  const router = useRouter();
  const [data, setData] = useState<Data>();
  const [sensor, setSensor] = useState<NativeStepState>();
  const [platform, setPlatform] = useState<NativeStepPlatform | null>(null);
  const native = platform !== null;
  const copy = stepPlatformCopy(platform);
  const [destination, setDestination] = useState("");
  const [vacationOpen, setVacationOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [achievement, setAchievement] = useState<StepAchievement>();
  const lastReward = useRef<string | undefined>(undefined);
  const active = useRef(true);
  const loading = useRef(false);

  const refresh = useCallback(async () => {
    if (loading.current || revision.current % 2) return;
    const version = revision.current;
    loading.current = true;
    try {
      const response = await fetch("/api/member/steps", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "Couldn't load your steps.");
      if (!active.current || version !== revision.current) return;
      const next = result.data as Data;
      setData(next); setError("");
      const reward = `${next.businessDate}:${next.activityPoints}:${next.streakPreserved}`;
      if (lastReward.current && lastReward.current !== reward) router.refresh();
      lastReward.current = reward;
      if (supportsNativeSteps()) {
        const state = await ZenithSteps.getState();
        if (active.current) setSensor(!state.memberId || state.memberId === next.memberId ? state : undefined);
      }
    } catch (error) { if (active.current) setError(error instanceof Error ? error.message : "Couldn't load your steps."); }
    finally { loading.current = false; }
  }, [router]);

  useEffect(() => {
    active.current = true; setPlatform(nativeStepPlatform());
    void refresh();
    const timer = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 15000);
    const visible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", visible);
    return () => { active.current = false; clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [refresh]);

  useEffect(() => {
    if (!data?.memberId || !supportsNativeSteps()) return;
    void ZenithSteps.start({ memberId: data.memberId, requestPermission: false }).then(state => {
      if (active.current) setSensor(!state.memberId || state.memberId === data.memberId ? state : undefined);
    }).catch(error => {
      if (active.current) setError(error instanceof Error ? error.message : "Reopen Zenith to resume counting.");
    });
  }, [data?.memberId]);

  async function enable() {
    if (!data) return;
    setBusy(true); setError("");
    try { setSensor(await ZenithSteps.start({ memberId: data.memberId, requestPermission: true })); await refresh(); }
    catch (error) { setError(error instanceof Error ? error.message : copy.permissionHelp); }
    finally { setBusy(false); }
  }

  async function vacation(enabled: boolean) {
    revision.current++;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/member/steps", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ active: enabled, location: destination }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "Couldn't update vacation mode.");
      setData(result.data); setVacationOpen(false);
    } catch (error) { setError(error instanceof Error ? error.message : "Couldn't update vacation mode."); }
    finally { revision.current++; setBusy(false); }
  }

  const steps = Math.max(data?.steps ?? 0, sensor?.businessDate === data?.businessDate ? sensor?.steps ?? 0 : 0);
  const next = STEP_MILESTONES.find(value => value > steps);
  return <article className="flex min-w-0 flex-col justify-between rounded-3xl border border-zenith-400/25 bg-gradient-to-br from-[#10382d] via-[#10271f] to-[#091813] p-6 shadow-glow">
    <header className="flex items-start gap-2">
      <button type="button" aria-expanded={expanded} aria-controls="step-rules" onClick={() => setExpanded(value => !value)}
        className="flex min-w-0 flex-1 items-center justify-between gap-1 text-left">
        <span><span className="flex items-center gap-1 whitespace-nowrap text-xs font-bold uppercase tracking-widest text-zenith-300 max-[360px]:tracking-normal"><Footprints size={15} /> Daily steps</span>
          <strong className="mt-2 block text-3xl font-black tabular-nums">{data ? steps.toLocaleString("en-IN") : "--"}</strong></span>
        <span className="ml-auto whitespace-nowrap text-right text-xs leading-5 text-amber-100 max-[360px]:text-[11px]">{data?.stepPoints ?? 0} step pt{data?.stepPoints === 1 ? "" : "s"}<br />{data?.activityPoints ?? 0}/5 daily pts</span>
        <ChevronDown size={19} className={expanded ? "rotate-180" : ""} />
      </button>
      <button type="button" aria-label="Share today's steps on Instagram" disabled={!data || !steps}
        onClick={() => data && setAchievement({ name: memberName, steps, points: data.activityPoints, businessDate: data.businessDate, location: data.location, protectedStreak: data.streakPreserved })}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-pink-300/25 bg-gradient-to-tr from-orange-400/15 to-fuchsia-400/15 text-pink-200 disabled:opacity-50">
        <Instagram size={23} />
      </button>
    </header>
    <div role="progressbar" aria-label="Steps towards 15,555" aria-valuenow={Math.min(steps, 15555)} aria-valuemin={0} aria-valuemax={15555} className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-200 transition-all" style={{ width: `${Math.min(100, steps / 15555 * 100)}%` }} /></div>
    <ol className="mt-2 grid grid-cols-5 gap-1 text-center">{STEP_MILESTONES.map((threshold, index) => <li key={threshold} className={`rounded-lg py-1.5 ${steps >= threshold ? "bg-zenith-400/15 text-zenith-200" : "bg-white/5 text-white/70"}`}><p className="text-[11px] sm:text-xs">{threshold.toLocaleString("en-IN")}</p><p className="mt-0.5 text-xs font-bold">{index + 1} pt{index ? "s" : ""}</p></li>)}</ol>
    <div className="mt-3 border-t border-white/15 pt-3"><div className="flex items-center justify-between gap-4"><div><h3 className="flex items-center gap-2 font-bold"><Plane size={18} /> Vacation mode</h3><p className="text-xs text-white/65">{data?.vacation.active ? `On · ${data.vacation.location} · Scan points paused` : vacationOpen ? "Save your destination to activate." : "Off · Scan points enabled"}</p></div>
      <button type="button" role="switch" aria-checked={Boolean(data?.vacation.active)} aria-label="Vacation mode" disabled={!data || busy} onClick={() => {
        if (data?.vacation.active) void vacation(false); else setVacationOpen(value => !value);
      }} className={`flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-40 ${data?.vacation.active ? "bg-zenith-400" : "bg-white/20"}`}><span className={`h-6 w-6 rounded-full bg-white shadow transition-transform ${data?.vacation.active ? "translate-x-6" : ""}`} /></button></div>
      <p className="mt-2 text-xs font-semibold leading-snug text-amber-200">Only switch on Vacation Mode when you’re out of station or won’t visit the gym.</p>
      {vacationOpen && <form onSubmit={event => { event.preventDefault(); void vacation(true); }} className="mt-4"><label htmlFor="vacation-destination" className="flex items-center gap-2 text-xs font-bold"><MapPin size={15} /> Where are you travelling?</label><input id="vacation-destination" required maxLength={100} autoFocus value={destination} onChange={event => setDestination(event.target.value)} placeholder="For example, Goa" className="mt-2 min-h-12 w-full rounded-xl border border-white/15 bg-black/25 px-4 text-sm" /><button type="submit" disabled={busy || !destination.trim()} className="mt-3 min-h-11 w-full rounded-xl bg-zenith-400 px-4 text-sm font-bold text-black disabled:opacity-40">{busy ? "Saving..." : "Start vacation mode"}</button></form>}
      {data?.location && !data.vacation.active && <p className="mt-3 text-xs text-white/50">Today's vacation activity: {data.location}. Vacation mode is now off.</p>}
    </div>
    <div id="step-rules" hidden={!expanded} className="mt-3 space-y-2 border-t border-white/10 pt-3 text-sm leading-relaxed">
      <p><b className="text-zenith-300">Sunday rewards</b> activate automatically. To earn points and protect your streak, choose either option.</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>Post a photo of Zenith Fitness on Instagram with <b>@zenithfitness360</b> clearly visible for staff verification.</li>
        <li>Walk at least <b>8,000 steps</b> for 1 point. Higher milestones earn up to 5 points.</li>
      </ul>
      <p>Scan points pause until you switch Vacation Mode off.</p>
      <button type="button" onClick={() => void refresh()} className="flex min-h-11 items-center gap-2 text-xs text-zenith-300"><RefreshCw size={16} /> Refresh steps · Resets at midnight IST</button>
    <p className="mt-4 text-sm leading-relaxed text-white/65">{data?.streakPreserved ? `Achievement unlocked! Your steps have protected today's streak.${next ? ` Next milestone: ${next.toLocaleString("en-IN")} steps.` : " All five milestones completed!"}` : data?.eligible ? `${steps < 8000 ? `${(8000 - steps).toLocaleString("en-IN")} more steps to protect your streak.` : "Goal reached. Waiting for your next sync."} Step rewards sync automatically.` : "Counting all week. Step rewards protect your streak on Sundays and vacation days."}</p>
    <p className="mt-2 text-xs leading-relaxed text-white/70">Scans, photo attendance and step rewards share a five-point daily limit. 8,000 eligible steps protect your streak. An active membership is required for rewards.</p>
    {!native && <p className="mt-4 rounded-xl bg-amber-200/10 p-3 text-xs leading-relaxed text-amber-100">Step counting needs the updated Zenith iPhone or Android app and a supported phone. Your browser can display synced steps and save achievements.</p>}
    {native && sensor?.enabled && sensor.permitted && <p className="mt-3 text-xs text-zenith-300">{copy.trackingStatus}{sensor.lastSyncedAt ? ` Last synced ${new Date(sensor.lastSyncedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}.` : " Waiting for first sync."}</p>}
    </div>
    {native && (!sensor?.permitted || !sensor?.enabled) && <button type="button" onClick={enable} disabled={!data || busy || sensor?.available === false} className="mt-4 min-h-12 w-full rounded-xl bg-zenith-400 px-4 font-bold text-black disabled:opacity-50">{sensor?.available === false ? "Step counting unavailable on this device" : "Enable daily step counting"}</button>}
    {error && <p role="alert" className="mt-3 text-sm text-amber-200">{error}</p>}
    <figure className="mt-3 border-t border-white/15 pt-3">
      <figcaption id="steps-audio-title" className="mb-2 text-sm font-semibold text-zenith-200">
        Audio Explanation of Steps Feature and Vacation Mode
      </figcaption>
      <audio controls preload="none" aria-labelledby="steps-audio-title" className="w-full" src="/audio/steps-and-vacation-mode.mp3" />
    </figure>
    {achievement && <StepStoryDialog achievement={achievement} onClose={() => setAchievement(undefined)} />}
  </article>;
}
