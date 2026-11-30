"use client";

import { Download, ImagePlus, Instagram, LoaderCircle, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createStepStory, storyBase64, type StepAchievement } from "@/lib/steps/achievement-story";
import { supportsNativeSteps, nativeStepPlatform, stepPlatformCopy, ZenithSteps } from "@/lib/steps/native";

export function StepStoryDialog({ achievement, onClose }: { achievement: StepAchievement; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [photo, setPhoto] = useState<File>();
  const [story, setStory] = useState<{ url: string; file: File; base64: string }>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const native = supportsNativeSteps();

  useEffect(() => {
    const element = dialog.current!; element.showModal();
    const overflow = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { element.close(); document.body.style.overflow = overflow; };
  }, []);

  useEffect(() => {
    let cancelled = false; let url: string | undefined;
    setStory(undefined); setError("");
    void createStepStory(achievement, photo).then(async blob => {
      const base64 = native ? await storyBase64(blob) : "";
      if (cancelled) return;
      url = URL.createObjectURL(blob);
      setStory({ url, file: new File([blob], `zenith-steps-${achievement.businessDate}.png`, { type: "image/png" }), base64 });
    }).catch(() => { if (!cancelled) setError("Couldn't create your story. Try another photo or try again."); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [achievement, photo, native, attempt]);

  async function share() {
    if (!story || busy) return;
    setBusy(true); setNotice("");
    try {
      if (native) await ZenithSteps.shareStory({ base64: story.base64 });
      else if (navigator.canShare?.({ files: [story.file] })) await navigator.share({ files: [story.file] });
      else setNotice("Save the image, then add it to your Instagram Story.");
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setNotice("Sharing is unavailable. Save the image and upload it in Instagram.");
    } finally { setBusy(false); }
  }

  async function save() {
    if (!story || busy) return;
    setBusy(true);
    try { await ZenithSteps.saveStory({ base64: story.base64 }); setNotice(stepPlatformCopy(nativeStepPlatform()).savedImage); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Use Share to save your image."); }
    finally { setBusy(false); }
  }

  return <dialog ref={dialog} aria-labelledby={titleId} onClose={onClose}
    className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl border border-amber-200/20 bg-[#10201b] p-0 text-[#f8f4e8] backdrop:bg-black/85">
    <div className="max-h-[90dvh] overflow-y-auto p-5">
      <header className="flex items-center justify-between gap-3"><h2 id={titleId} className="text-xl font-black">Your achievement seal</h2>
        <button type="button" autoFocus onClick={onClose} aria-label="Close achievement" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10"><X size={20} /></button></header>
      <div className="mx-auto mt-4 aspect-[9/16] w-full max-w-[27dvh] overflow-hidden rounded-2xl bg-black/20">
        {story ? <img src={story.url} alt={`Zenith achievement: ${achievement.steps.toLocaleString()} steps completed${achievement.location ? ` in ${achievement.location}` : " on Sunday"}`} width={1080} height={1920} className="h-full w-full object-contain" />
          : <div role="status" className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-sm">{error ? <><p>{error}</p><button type="button" onClick={() => setAttempt(value => value + 1)} className="min-h-11 rounded-xl bg-white/10 px-4">Try again</button></> : <><LoaderCircle className="animate-spin" /> Creating your seal...</>}</div>}
      </div>
      <label className="mt-4 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 text-sm font-bold"><ImagePlus size={17} /> {photo ? "Change background photo" : "Add a background photo"}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={event => {
          const file = event.target.files?.[0];
          if (file && file.size > 12 * 1024 * 1024) { setNotice("Choose a photo smaller than 12 MB."); return; }
          if (file) { setPhoto(file); setNotice(""); }
        }} /></label>
      {photo && <button type="button" onClick={() => setPhoto(undefined)} className="mt-1 min-h-11 w-full text-xs text-white/60">Remove photo</button>}
      <button type="button" disabled={!story || busy} onClick={share} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-orange-500 font-bold disabled:opacity-50"><Instagram size={18} /> Share to Instagram</button>
      {native ? <button type="button" disabled={!story || busy} onClick={save} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white/10 font-bold disabled:opacity-50"><Download size={18} /> Save image</button>
        : story && <a href={story.url} download={story.file.name} className="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 font-bold"><Download size={18} /> Save image</a>}
      <p className="mt-3 text-center text-xs leading-relaxed text-white/60">Choose Instagram in the share sheet if available, or save and upload the image to your Story. Your background photo stays on your device.</p>
      {notice && <p role="status" className="mt-3 text-center text-xs text-amber-200">{notice}</p>}
    </div>
  </dialog>;
}
