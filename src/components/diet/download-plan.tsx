"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { Capacitor } from "@capacitor/core";
import type { DietPlan } from "@/lib/diet-plan";
import { dietDocument } from "@/lib/diet-pdf";

async function logo() {
  const res = await fetch("/brand/zenith-fitness-logo.png");
  if (!res.ok) throw Error("Logo unavailable");
  const blob = await res.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
export function DownloadPlan({ plan }: { plan: DietPlan }) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function download() {
    setBusy(true);
    setMessage("");
    try {
      const [pdf, fonts, image] = await Promise.all([
        import("pdfmake/build/pdfmake"),
        import("pdfmake/build/vfs_fonts"),
        logo(),
      ]);
      const doc = pdf.default.createPdf(
        dietDocument(plan, image),
        undefined,
        undefined,
        fonts.default as unknown as Record<string, string>,
      );
      if (Capacitor.isNativePlatform()) {
        const base64 = await new Promise<string>((resolve) =>
          doc.getBase64(resolve),
        );
        const { ZenithSteps: plugin } = await import("@/lib/steps/native");
        await plugin.saveDietPdf({ base64 });
      } else
        await new Promise<void>((resolve) =>
          doc.download("Zenith-Diet-Plan.pdf", resolve),
        );
    } catch {
      setMessage(
        "Could not save the PDF. Retry in your browser or update the Zenith app.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={download}
        className="inline-flex items-center gap-2 rounded-xl bg-[#e5c553] px-4 py-3 text-sm font-bold text-[#07110e]"
      >
        <Download size={16} />
        {busy ? "Preparing…" : "Download PDF"}
      </button>
      {message && (
        <p role="alert" className="text-sm text-amber-100">
          {message}
        </p>
      )}
    </div>
  );
}
