"use client";

import { ChevronLeft, ChevronRight, Flame, Instagram, LockKeyhole, Sparkles, X } from "lucide-react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { getStreakAward } from "@/lib/utils/streak-awards";
import { refreshCurrentRoute } from "@/lib/route-refresh";
const StreakStoryDialog = dynamic(() => import("@/components/dashboard/streak-story-dialog").then(module => module.StreakStoryDialog));
import { getNextIndiaMidnight, getZeeBusinessDate, getZeeLine, getZeeProgress, zeeStages, type ZeeStage } from "@/lib/utils/zee";

export type ZeeStreakProps = {
  memberName: string;
  currentStreak: number;
  streakExpiresAt: string | null;
  streakExpiresSoon: boolean;
  streakBusinessDate: string;
};

function ZeeImage({ stage, large = false }: { stage: ZeeStage; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span role="img" aria-label={`Zee — ${stage.name}`} className="flex h-full items-center justify-center text-6xl">🐱</span>;
  return <Image src={stage.image} alt={`Zee — ${stage.name}`} width={512} height={512}
    sizes={large ? "(max-width: 640px) 75vw, 320px" : "(max-width: 640px) 140px, 180px"}
    loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-contain" />;
}

function ZeeGallery({ streak, onClose }: { streak: number; onClose: () => void }) {
  const current = getZeeProgress(streak);
  const [index, setIndex] = useState(current.index);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const titleId = useId();
  const stage = zeeStages[index];
  const locked = streak < stage.days;
  const move = (delta: number) => setIndex(value => Math.max(0, Math.min(zeeStages.length - 1, value + delta)));

  useEffect(() => {
    const element = dialog.current!;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => { element.close(); document.body.style.overflow = previousOverflow; };
  }, []);

  return <dialog ref={dialog} aria-labelledby={titleId} onClose={() => { if (!dialog.current?.open) onClose(); }}
    onClick={event => { if (event.target === dialog.current) onClose(); }}
    onKeyDown={event => {
      if (event.key === "Tab") {
        const buttons = Array.from(dialog.current!.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
      if (event.key === "ArrowLeft") { event.preventDefault(); move(-1); }
      if (event.key === "ArrowRight") { event.preventDefault(); move(1); }
    }}
    className="zee-dialog m-auto w-[calc(100%-2rem)] max-w-lg rounded-3xl border border-amber-300/25 bg-[#10201b] p-0 text-[#f8f4e8] shadow-2xl backdrop:bg-black/80">
    <div className="max-h-[85dvh] overflow-y-auto p-5 sm:p-7">
      <header className="flex items-start justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-[.2em] text-amber-200">Tiny paws. Big streaks.</p>
          <h2 id={titleId} className="mt-2 text-2xl font-black">Zee’s evolution</h2></div>
        <button type="button" autoFocus onClick={onClose} aria-label="Close Zee’s evolution" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10"><X size={20} /></button>
      </header>
      <p className="mt-3 text-sm text-white/60">Your current streak unlocks Zee’s armor. Every little visit counts.</p>
      <div className="relative mt-4 rounded-2xl bg-gradient-to-b from-amber-200/[.08] to-transparent"
        style={{ touchAction: "pan-y" }}
        onTouchStart={event => { const t = event.touches[0]; touch.current = { x: t.clientX, y: t.clientY }; }}
        onTouchEnd={event => {
          const start = touch.current; touch.current = null;
          if (!start) return;
          const end = event.changedTouches[0];
          const dx = end.clientX - start.x;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(end.clientY - start.y)) move(dx < 0 ? 1 : -1);
        }}>
        <div className={`mx-auto h-[min(38dvh,320px)] max-w-80 ${locked ? "opacity-60" : ""}`}><ZeeImage key={stage.image} stage={stage} large /></div>
        <span className="absolute left-3 top-3 rounded-full bg-black/40 px-3 py-1 text-xs font-bold text-amber-100">Day {stage.days}{stage.days === 100 ? "+" : ""}</span>
        {locked && <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-black/60 px-3 py-1 text-xs"><LockKeyhole size={12} /> Locked preview</span>}
      </div>
      <div className="mt-3 text-center" aria-live="polite" aria-atomic="true">
        <h3 className="text-xl font-black">{stage.name}</h3>
        <p className="mt-1 min-h-10 text-sm text-white/65">{locked ? `${stage.days - streak} more streak days to unlock` : index === current.index ? "Your current Zee" : "Unlocked with your current streak"}</p>
      </div>
      <nav aria-label="Zee evolution stages" className="mt-3 flex items-center justify-between gap-3">
        <button type="button" onClick={() => move(-1)} disabled={index === 0} aria-label="Previous Zee stage" className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 disabled:opacity-25"><ChevronLeft /></button>
        <span className="text-sm text-white/55">{index + 1} / {zeeStages.length}</span>
        <button type="button" onClick={() => move(1)} disabled={index === zeeStages.length - 1} aria-label="Next Zee stage" className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 disabled:opacity-25"><ChevronRight /></button>
      </nav>
      <div className="mt-4 grid grid-cols-5 gap-2" aria-label="Jump to a Zee stage">
        {zeeStages.map((item, i) => <button type="button" key={item.days} onClick={() => setIndex(i)}
          aria-label={`Day ${item.days}: ${item.name}${streak < item.days ? ", locked preview" : ", unlocked"}`}
          aria-pressed={index === i}
          className={`flex min-h-11 items-center justify-center gap-1 rounded-xl border text-xs font-bold ${index === i ? "border-amber-300 bg-amber-300/15 text-amber-100" : "border-white/10 bg-white/5 text-white/60"}`}>
          {streak < item.days && <LockKeyhole size={10} />} {item.days}
        </button>)}
      </div>
      <p className="mt-4 text-center text-xs text-white/45">Swipe to explore · A fresh streak starts Zee’s journey again.</p>
    </div>
  </dialog>;
}

export function ZeeStreakCard(props: ZeeStreakProps) {
  const router = useRouter();
  const [businessDate, setBusinessDate] = useState(props.streakBusinessDate);
  const [clock, setClock] = useState<number | null>(null);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const expiresAt = props.streakExpiresAt ? Date.parse(props.streakExpiresAt) : null;
  const expired = clock !== null && expiresAt !== null && clock > expiresAt;
  const streak = expired ? 0 : props.currentStreak;
  const expiresSoon = streak > 0 && (clock !== null && expiresAt !== null ? expiresAt - clock <= 4 * 3600000 : props.streakExpiresSoon);
  const progress = getZeeProgress(streak);
  const award = getStreakAward(streak);
  const quote = getZeeLine(streak, businessDate, expiresSoon);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = (refresh: boolean) => {
      const now = new Date();
      setClock(now.getTime());
      setBusinessDate(getZeeBusinessDate(now));
      if (refresh) refreshCurrentRoute(() => router.refresh());
      const deadlines = [getNextIndiaMidnight(now).getTime()];
      if (expiresAt !== null) deadlines.push(expiresAt - 4 * 3600000, expiresAt + 1);
      const next = Math.min(...deadlines.filter(time => time > now.getTime()));
      clearTimeout(timer);
      timer = setTimeout(() => sync(true), next - now.getTime() + 50);
    };
    const focus = () => sync(true);
    const visible = () => { if (document.visibilityState === "visible") sync(true); };
    sync(false);
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", visible);
    return () => { clearTimeout(timer); window.removeEventListener("focus", focus); document.removeEventListener("visibilitychange", visible); };
  }, [expiresAt, router]);

  const openGallery = (button: HTMLButtonElement) => { opener.current = button; setGalleryOpen(true); };
  const closeGallery = () => { setGalleryOpen(false); requestAnimationFrame(() => opener.current?.focus()); };

  const percent = progress.next
    ? 100 * progress.days / progress.next.days
    : 100;
  return <article className="zee-card relative flex min-w-0 flex-col justify-between gap-4 overflow-hidden rounded-3xl border border-amber-300/25 bg-gradient-to-br from-[#332c15] via-[#172219] to-[#091813] p-6 shadow-glow">
    <header className="flex items-start justify-between gap-2">
      <div>
        <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-200"><Flame size={16} /> Daily streak</h2>
        <p className="mt-2 text-3xl font-black tabular-nums">{progress.days} day{progress.days === 1 ? "" : "s"}</p>
        <p className="mt-1 text-sm font-medium text-amber-100">{award.emoji} {award.label}</p>
      </div>
      <button type="button" aria-label="Flex your streak on Instagram" onClick={event => { opener.current = event.currentTarget; setStoryOpen(true); }}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-pink-300/25 bg-gradient-to-tr from-orange-400/15 to-fuchsia-400/15 text-pink-200">
        <Instagram size={23} />
      </button>
    </header>
    <button type="button" onClick={event => openGallery(event.currentTarget)} aria-label="Meet Zee and explore her evolution"
      className="flex w-full items-center gap-3 text-left">
      <span className="relative h-20 w-16 shrink-0 rounded-full bg-amber-300/5">
        <ZeeImage key={progress.stage.image} stage={progress.stage} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between text-sm font-semibold text-amber-100">
          {progress.next ? "Zee’s next look" : "Legendary Zee"} <ChevronRight size={16} />
        </span>
        <span className="my-2 block h-1.5 overflow-hidden rounded-full bg-white/10">
          <span className="block h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-200" style={{width: percent + "%"}} />
        </span>
        <span className="block text-xs text-white/75">{progress.next ? `Day ${progress.next.days} · ${progress.remaining} ${progress.remaining === 1 ? "day" : "days"} to go` : "All looks unlocked"}</span>
      </span>
    </button>
    {expiresSoon && <p role="status" className="mt-2 text-xs font-bold text-amber-200">Your streak expires soon. Record an eligible visit or step goal today.</p>}
    <p className="border-t border-amber-200/20 pt-3 text-sm leading-5 text-amber-50" aria-live="polite">
      <Sparkles className="inline text-amber-200" size={13} /> <b>Zee says</b> “{quote}”
    </p>
    {galleryOpen && <ZeeGallery streak={progress.days} onClose={closeGallery} />}
    {storyOpen && <StreakStoryDialog name={props.memberName} streak={progress.days} businessDate={businessDate}
      onClose={() => { setStoryOpen(false); requestAnimationFrame(() => opener.current?.focus()); }} />}
  </article>;
}
