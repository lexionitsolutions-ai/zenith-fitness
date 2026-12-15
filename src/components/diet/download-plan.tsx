"use client";
import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";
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

function SaveOptions({ file }: { file: File }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const link = URL.createObjectURL(file);
    setUrl(link);
    return () => URL.revokeObjectURL(link);
  }, [file]);
  let supported = false;
  try {
    supported =
      typeof navigator.share === "function" &&
      navigator.canShare?.({ files: [file] }) === true;
  } catch {
    /* Some webviews reject file capability checks. */
  }
  const ios = Capacitor.getPlatform() === "ios";
  async function share() {
    // A new tap supplies user activation after PDF generation or a native failure.
    try {
      await navigator.share({ files: [file], title: "Zenith Diet Plan" });
    } catch (error) {
      if ((error as Error)?.name !== "AbortError") setFailed(true);
    }
  }
  const link = window.location.origin + "/diet-consultation";
  return (
    <div className="max-w-sm space-y-2" role="status">
      {supported && (
        <>
          <button type="button" onClick={share} className={button}>
            <Share size={16} />
            Share PDF
          </button>
          <p className="text-sm text-amber-100">
            {ios
              ? "Choose Save to Files in the share menu."
              : "Choose where to save your PDF."}
          </p>
        </>
      )}
      {url && (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          download={filename}
          className={
            supported ? "block py-2 text-sm text-amber-200 underline" : button
          }
        >
          Open PDF
        </a>
      )}
      {ios && (
        <details open={!supported || failed} className="text-sm text-white/80">
          <summary>Save using Safari</summary>
          <p className="mt-2">
            Open this link in Safari, sign in and tap Download PDF. Use Share →
            Save to Files.
          </p>
          <p className="my-2 select-all break-all">{link}</p>
          <button
            type="button"
            className="text-amber-200 underline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? "Link copied" : "Copy Diet link"}
          </button>
        </details>
      )}
    </div>
  );
}
export function DownloadPlan({ plan }: { plan: DietPlan }) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [prepared, setPrepared] = useState<{
    plan: DietPlan;
    file: File;
  } | null>(null);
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
      if (!Capacitor.isNativePlatform()) {
        await new Promise<void>((resolve) => doc.download(filename, resolve));
        return;
      }
      const blob = await new Promise<Blob>((resolve) => doc.getBlob(resolve));
      try {
        const { ZenithSteps } = await import("@/lib/steps/native");
        const encoded = await dataURL(blob);
        await ZenithSteps.saveDietPdf({
          base64: encoded.slice(encoded.indexOf(",") + 1),
        });
      } catch {
        // Installed shells may predate saveDietPdf. Keep this file only in memory.
        setPrepared({
          plan,
          file: new File([blob], filename, { type: "application/pdf" }),
        });
      }
    } catch {
      setMessage(
        "Could not prepare the PDF. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (prepared?.plan === plan) return <SaveOptions file={prepared.file} />;
  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={download}
        className={button}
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
