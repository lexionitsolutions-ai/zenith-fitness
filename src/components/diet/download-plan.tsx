"use client";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import type { DietPlan } from "@/lib/diet-plan";
import { dietDocument } from "@/lib/diet-pdf";

const filename = "Zenith-Diet-Plan.pdf";
const button =
  "inline-flex items-center gap-2 rounded-xl bg-[#e5c553] px-4 py-3 text-sm font-bold text-[#07110e]";

function dataURL(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
async function logo() {
  const res = await fetch("/brand/zenith-fitness-logo.png");
  if (!res.ok) throw Error("Logo unavailable");
  return dataURL(await res.blob());
}


async function prepare(plan: DietPlan) {
  const [pdf, fonts, image] = await Promise.all([
    import("pdfmake/build/pdfmake"),
    import("pdfmake/build/vfs_fonts"),
    logo(),
  ]);
  const doc = pdf.default.createPdf(
    dietDocument(plan, image), undefined, undefined,
    fonts.default as unknown as Record<string, string>,
  );
  const blob = await new Promise<Blob>((resolve) => doc.getBlob(resolve));
  return new File([blob], filename, { type: "application/pdf" });
}

export function DownloadPlan({ plan }: { plan: DietPlan }) {
  const [ready, setReady] = useState<{ plan: DietPlan; file: File }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [attempt, retry] = useState(0);
  // Web Share requires a fresh user gesture, so finish rendering before the tap.
  useEffect(() => {
    let active = true;
    setMessage("");
    setReady(undefined);
    prepare(plan).then(file => {
      if (active) setReady({ plan, file });
    }).catch(() => {
      if (active) setMessage("Could not prepare the PDF. Tap to retry.");
    });
    return () => { active = false; };
  }, [plan, attempt]);

  const file = ready?.plan === plan ? ready.file : undefined;
  async function download() {
    if (!file) { retry(n => n + 1); return; }
    setMessage("");
    setBusy(true);
    try {
      const android = Capacitor.getPlatform() === "android";
      async function saveNative(pdf: File) {
        const { ZenithSteps } = await import("@/lib/steps/native");
        const encoded = await dataURL(pdf);
        const result = await ZenithSteps.saveDietPdf({base64: encoded.slice(encoded.indexOf(",") + 1)});
        if (result?.downloads) setMessage("Diet plan saved to Downloads.");
      }
      if (android) {
        try {
          await saveNative(file);
          return;
        } catch {
          if (!navigator.canShare?.({ files: [file] })) throw Error("Save failed");
        }
      }
      try {
        if (navigator.share && navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: "Zenith Diet Plan" });
          return;
        }
      } catch (error) {
        if ((error as Error)?.name === "AbortError") return;
        if (android) throw error;
      }
      if (Capacitor.isNativePlatform()) {
        await saveNative(file);
        return;
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch {
      setMessage("Could not share this PDF. Please try again or open your diet plan in a browser.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" disabled={busy || (!file && !message)} onClick={download} className={button}>
        <Download size={16} />
        {busy ? "Saving PDF…" : file ? "Download PDF" : message ? "Retry PDF" : "Preparing PDF…"}
      </button>
      {message && <p role="alert" className="text-sm text-amber-100">{message}</p>}
    </div>
  );
}
