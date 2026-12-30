"use client";
import { useEffect, useState, useRef } from "react";
import { supportsMealRecording } from "./recording-support";
import { Capacitor } from "@capacitor/core";
import { Mic } from "lucide-react";
import { spokenItems, type Item } from "@/lib/meal-speech";

export function VoiceInput({
  ai,
  add,
}: {
  ai: boolean;
  add: (items: Item[]) => void;
}) {
  const [open, setOpen] = useState(false),
    [text, setText] = useState(""),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [recording, setRecording] = useState(false);
  const [canRecord, setCanRecord] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const [android, setAndroid] = useState(false);
  const locked = useRef(false);
  const [streaming, setStreaming] = useState<MediaStream | null>(null);
  const alive = useRef(true);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    alive.current = true;
    setAndroid(Capacitor.getPlatform() === "android");
    setCanRecord(supportsMealRecording());
    const pause = () => {
      const r = recorder.current;
      if (document.hidden && r?.state === "recording") r.stop();
    };
    document.addEventListener("visibilitychange", pause);
    const form = box.current?.closest("form");
    const reset = () => {
      setOpen(false);
      setStatus("");
      setText("");
    };
    form?.addEventListener("reset", reset);
    function launch(voice: boolean) {
      if (locked.current) return;
      if (Capacitor.getPlatform() === "android") voice = false;
      setOpen(voice);
      setStatus("");
      box.current?.closest("section")?.scrollIntoView();
      if (voice && ai && supportsMealRecording()) void record();
      else if (!voice)
        form
          ?.querySelector<HTMLInputElement>("input[placeholder='1 bowl']")
          ?.focus({ preventScroll: true });
    }
    const shortcut = (event: Event) =>
      launch((event as CustomEvent<boolean>).detail);
    window.addEventListener("meal-shortcut", shortcut);
    const mode = new URLSearchParams(location.search).get("voice");
    const init = requestAnimationFrame(() => {
      const tapped = Number(sessionStorage.getItem("mealVoiceTap"));
      sessionStorage.removeItem("mealVoiceTap");
      if (mode === null) return;
      history.replaceState(history.state, "", "/diet-logging#log-meal");
      if (mode === "1" && Date.now() - tapped > 30000) setOpen(true);
      else launch(mode === "1");
    });
    return () => {
      document.removeEventListener("visibilitychange", pause);
      cancelAnimationFrame(init);
      window.removeEventListener("meal-shortcut", shortcut);
      form?.removeEventListener("reset", reset);
      alive.current = false;
      const r = recorder.current;
      if (r) {
        r.onstop = null;
        r.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);
  async function parse(input: File | string) {
    setBusy(true);
    setStatus(
      typeof input === "string"
        ? "Reading your meal..."
        : "Transcribing your meal...",
    );
    try {
      const local = typeof input === "string" && spokenItems(input);
      let items: Item[];
      if (local) items = local;
      else {
        if (!ai) throw Error();
        const data = new FormData();
        data.set("input", input);
        const response = await fetch("/diet-logging/voice", {
          method: "POST",
          headers: { "x-zenith-voice": "1" },
          body: data,
        });
        if (!response.ok) throw Error();
        const result = await response.json();
        items = result.items;
        setText(result.transcript);
      }
      if (!alive.current) return;
      add(items);
      setStatus("Review the quantities below before saving.");
      setOpen(false);
    } catch {
      setStatus(
        "Couldn’t read this meal. Try keyboard dictation or enter the foods below.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function record() {
    if (!supportsMealRecording()) return;
    if (recorder.current?.state === "recording") {
      recorder.current?.stop();
      return;
    }
    if (locked.current || document.hidden) return;
    locked.current = true;
    setStatus("Starting microphone...");
    setBusy(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current || document.hidden) {
        setStatus("Tap Start recording to try again.");
        locked.current = false;
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
      recorder.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onstop = () => {
        clearTimeout(timeout);
        r.stream.getTracks().forEach((t) => t.stop());
        locked.current = false;
        setStreaming(null);
        setRecording(false);
        if (alive.current)
          void parse(
            new File(chunks, "meal", {
              type: (r.mimeType || chunks[0]?.type || "audio/mp4").split(
                ";",
              )[0],
            }),
          );
      };
      r.start();
      setStreaming(stream);
      setStatus("");
      setRecording(true);
      const timeout = setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 30000);
    } catch {
      locked.current = false;
      stream?.getTracks().forEach((t) => t.stop());
      setStatus(
        "Microphone unavailable. Use your keyboard microphone or type the meal.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (android) return null;
  return (
    <div ref={box} className="space-y-2">
      <button
        type="button"
        disabled={busy || recording}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setStatus("");
          if (!open && ai && canRecord) void record();
          setText("");
        }}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-200/40 px-4 font-bold text-amber-200"
      >
        <Mic size={17} /> {open ? "Voice log open" : "Voice log"}
      </button>
      {open && (
        <div className="space-y-3 rounded-xl bg-black/20 p-3">
          <p className="text-sm">
            Say your full meal in Marathi, Hindi or English. Include each
            quantity.
          </p>
          {ai && !canRecord ? (
            <p className="text-sm text-amber-200">
              Tap the box below and use your keyboard microphone, then tap Add
              foods from text. Direct recording requires the latest app update.
              Complex descriptions go to Google Gemini.
            </p>
          ) : ai ? (
            <>
              <p className="text-xs text-white/60">
                Google Gemini processes recordings and complex descriptions. Say
                food details only.
              </p>
              {streaming && <Wave stream={streaming} />}
              <button
                type="button"
                disabled={busy}
                onClick={record}
                className={
                  "min-h-12 w-full rounded-xl px-4 font-bold " +
                  (recording
                    ? "bg-red-600 text-white"
                    : "bg-amber-300 text-black")
                }
              >
                {recording ? "Stop & transcribe" : "Start recording (30 sec)"}
              </button>
            </>
          ) : (
            <p className="text-xs">
              Use your keyboard microphone for dictation. AI recording is
              unavailable on this account.
            </p>
          )}
          <textarea
            placeholder="एक चपाती दोन केळी आणि पाच अंडी"
            aria-label="Meal description"
            maxLength={1500}
            className="w-full rounded-xl bg-black/30 p-3"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            type="button"
            disabled={!text.trim() || recording || busy}
            onClick={() => parse(text)}
            className="font-bold text-amber-200 disabled:opacity-40"
          >
            Add foods from text
          </button>
        </div>
      )}
      {!open && text && <p className="text-sm text-white/70">{text}</p>}
      {status && (
        <p role="status" className="text-sm text-amber-100">
          {status}
        </p>
      )}
    </div>
  );
}

function Wave({ stream }: { stream: MediaStream }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(
      () => setSeconds((n) => Math.min(30, n + 1)),
      1000,
    );
    let frame = 0,
      audio: AudioContext | undefined;
    try {
      audio = new AudioContext();
      void audio.resume().catch(() => {});
      const analyser = audio.createAnalyser();
      analyser.fftSize = 1024;
      audio.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      const bars = Array<number>(60).fill(2);
      const ctx = canvas.current!.getContext("2d")!;
      let last = 0;
      function draw(now: number) {
        if (now - last > 55) {
          last = now;
          analyser.getByteTimeDomainData(samples);
          const peak = samples.reduce(
            (p, v) => Math.max(p, Math.abs(v - 128)),
            0,
          );
          bars.shift();
          bars.push(Math.min(76, 2 + peak * 1.7));
          ctx.clearRect(0, 0, 600, 80);
          ctx.fillStyle = "#61e3a3";
          bars.forEach((h, i) => ctx.fillRect(10 * i, 40 - h / 2, 6, h));
        }
        frame = requestAnimationFrame(draw);
      }
      frame = requestAnimationFrame(draw);
    } catch {
      /* Timer and stop remain usable without Web Audio. */
    }
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(frame);
      void audio?.close();
    };
  }, [stream]);
  return (
    <div className="rounded-xl bg-black/30 p-3">
      <div className="flex items-center gap-2 font-bold">
        <span className="h-3 w-3 animate-pulse rounded-full bg-red-500" />
        Listening
        <span className="ml-auto tabular-nums">
          0:{String(seconds).padStart(2, "0")} / 0:30
        </span>
      </div>
      <canvas
        ref={canvas}
        width={600}
        height={80}
        className="mt-2 w-full"
        aria-hidden="true"
      />
    </div>
  );
}
