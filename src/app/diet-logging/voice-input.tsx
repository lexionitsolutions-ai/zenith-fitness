"use client";
import { useEffect, useState, useRef } from "react";
import { supportsMealRecording } from "./recording-support";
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
  const alive = useRef(true);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    alive.current = true;
    setCanRecord(supportsMealRecording());
    const form = box.current?.closest("form");
    const reset = () => {
      setOpen(false);
      setStatus("");
      setText("");
    };
    form?.addEventListener("reset", reset);
    const shortcut = (event: Event) => {
      if (recorder.current?.state !== "recording")
        setOpen((event as CustomEvent<boolean>).detail);
    };
    window.addEventListener("meal-shortcut", shortcut);
    if (new URLSearchParams(location.search).get("voice") === "1")
      setOpen(true);
    return () => {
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
    setStatus("Reading your meal...");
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
    if (recording) {
      recorder.current?.stop();
      return;
    }
    setStatus("");
    setBusy(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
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
        setRecording(false);
        if (alive.current)
          void parse(
            new File(chunks, "meal", { type: r.mimeType.split(";")[0] }),
          );
      };
      r.start();
      setRecording(true);
      const timeout = setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 30000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setStatus(
        "Microphone unavailable. Use your keyboard microphone or type the meal.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div ref={box} className="space-y-2">
      <button
        type="button"
        disabled={busy || recording}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setStatus("");
          setText("");
        }}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-200/40 px-4 font-bold text-amber-200"
      >
        <Mic size={17} /> Voice log
      </button>
      {open && (
        <div className="space-y-3 rounded-xl bg-black/20 p-3">
          <p className="text-sm">
            Say your full meal in Marathi, Hindi or English. Include each
            quantity.
          </p>
          {ai && !canRecord ? (
            <p className="text-sm text-amber-200">
              Tap the box below and use your keyboard microphone, then tap Add foods from text. Direct recording requires the latest app update. Complex descriptions go to Google Gemini.
            </p>
          ) : ai ? (
            <>
              <p className="text-xs text-white/60">
                Google Gemini processes recordings and complex descriptions. Say
                food details only.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={record}
                className="min-h-11 rounded-xl bg-amber-300 px-4 font-bold text-black"
              >
                {recording ? "Stop and transcribe" : "Record meal (30 sec)"}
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
