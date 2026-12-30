"use client";
import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { DietPdfViewer } from "./diet-pdf-viewer";
import { ZenithSteps } from "@/lib/steps/native";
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
  const base64 = await new Promise<string>((resolve) => doc.getBase64(resolve));
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  return { base64, file: new File([bytes], filename, { type: "application/pdf" }) };
}

export function DownloadPlan({ plan, browserOnly = false }: { plan: DietPlan; browserOnly?: boolean }) {
  const [ready, setReady] = useState<{ plan: DietPlan; file: File; base64: string }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const [android, setAndroid] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setMessage("");
    setReady(undefined);
    setOpen(false);
    setAndroid(Capacitor.getPlatform() === "android" || /Android/i.test(navigator.userAgent));
    prepare(plan).then(result => {
      if (active) setReady({ plan, ...result });
    }).catch(() => {
      if (active) {
        setMessage("Could not prepare the PDF. Tap to retry.");
      }
    });
    return () => { active = false; };
  }, [plan, attempt]);

  const pdf = ready?.plan === plan ? ready : undefined;
  async function download() {
    if (!pdf) { retry(n => n + 1); return; }
    if (android) { setOpen(true); return; }
    setMessage("");
    setBusy(true);
    try {
      if (!browserOnly) {
        try {
          if (navigator.share && navigator.canShare?.({ files: [pdf.file] })) {
            await navigator.share({ files: [pdf.file], title: "Zenith Diet Plan" });
            return;
          }
        } catch (error) {
          if ((error as Error)?.name === "AbortError") return;
        }
        if (Capacitor.isNativePlatform()) {
          await ZenithSteps.saveDietPdf({ base64: pdf.base64 });
          return;
        }
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(pdf.file);
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch {
      setMessage("Could not save the PDF. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" disabled={busy || (!pdf && !message)} onClick={download} className={button}>
        {android ? <FileText size={16} /> : <Download size={16} />}
        {pdf ? (android ? "View Diet PDF" : "Download PDF") : message ? "Retry PDF" : "Preparing PDF..."}
      </button>
      {open && pdf && <DietPdfViewer file={pdf.file} onClose={() => setOpen(false)} />}
      {message && <p role="status" className="text-sm text-amber-100">{message}</p>}
    </div>
  );
}
