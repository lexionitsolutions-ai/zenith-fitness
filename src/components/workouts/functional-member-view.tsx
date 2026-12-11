"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";

export const FUNCTIONAL_ORIGIN = "https://functional-interface-ten.vercel.app";

/** One shared batch library/player; all programming remains in the trainer interface. */
export function FunctionalMemberView() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const timeout = window.setTimeout(() => setFailed(true), 20000);
    function receive(event: MessageEvent) {
      if (event.origin !== FUNCTIONAL_ORIGIN || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === "zenith-functional-ready") {
        window.clearTimeout(timeout); setReady(true); setFailed(false);
      }
      if (event.data?.type === "zenith-functional-playback" && typeof event.data.playing === "boolean") {
        setPlaying(event.data.playing);
      }
    }
    window.addEventListener("message", receive);
    return () => { window.clearTimeout(timeout); window.removeEventListener("message", receive); };
  }, [revision]);

  useEffect(() => {
    if (!playing) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") frame.current?.contentWindow?.postMessage({ type: "zenith-functional-close" }, FUNCTIONAL_ORIGIN);
    }
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = overflow; document.removeEventListener("keydown", onKey); };
  }, [playing]);

  function retry() {
    setReady(false); setFailed(false); setPlaying(false); setRevision(value => value + 1);
  }

  return <main aria-label="Functional batches" className={playing ? "fixed inset-0 z-[100] bg-[#020617]" : "mx-auto max-w-5xl px-3 pb-28 pt-4 sm:px-8"}>
    <div className={playing ? "relative h-[100dvh]" : "relative min-h-[480px] overflow-hidden rounded-3xl border border-zenith-400/20 bg-[#020617]"}>
      {!ready && <div role="status" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[#07110e] p-6 text-center text-sm text-white/65">
        {failed ? <><p>Functional batches could not load. Check your connection and try again.</p><button onClick={retry} className="flex min-h-11 items-center gap-2 rounded-xl bg-zenith-500 px-5 font-bold text-slate-950"><RefreshCw size={17} />Retry</button></> : <><LoaderCircle className="animate-spin text-zenith-400" /><p>Opening functional batches…</p></>}
      </div>}
      <iframe key={revision} ref={frame} title="Functional batches and workout player" src={`${FUNCTIONAL_ORIGIN}/?view=member`}
        allow="autoplay; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
        onLoad={() => frame.current?.contentWindow?.postMessage({ type: "zenith-functional-handshake" }, FUNCTIONAL_ORIGIN)}
        onError={() => { setReady(false); setFailed(true); }}
        className={playing ? "h-full w-full border-0" : "h-[calc(100dvh-14rem)] min-h-[480px] w-full border-0"} />
    </div>
  </main>;
}
