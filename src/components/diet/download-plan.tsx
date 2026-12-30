"use client";
import { useEffect, useState } from "react";
import { Download, Share2 } from "lucide-react";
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
  const [link, setLink] = useState("");
  const [android, setAndroid] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    setMessage("");
    setReady(undefined);
    setLink("");
    setAndroid(Capacitor.getPlatform() === "android");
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
  useEffect(() => {
    if (!link) return;
    const timer = setTimeout(() => {
      setLink("");
      setMessage("PDF link expired. Tap Share PDF to create another.");
    }, 600000);
    return () => clearTimeout(timer);
  }, [link]);
  async function createLink() {
    setLink("");
    setMessage("");
    setBusy(true);
    try {
      const response = await fetch("/api/diet-pdf", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issue: true }),
      });
      if (!response.ok) throw Error();
      const { ticket } = await response.json();
      setLink(location.origin + "/shared-diet#" + ticket);
    } catch {
      setMessage("Could not create a PDF link. Please try again.");
    } finally { setBusy(false); }
  }
  async function download(share = false) {
    if (!pdf && android) { await createLink(); return; }
    if (!pdf) { retry(n => n + 1); return; }
    setMessage("");
    setBusy(true);
    try {
      if (android) {
        if (share) {
          if (navigator.share && navigator.canShare?.({ files: [pdf.file] })) {
            try {
              await navigator.share({ files: [pdf.file], title: "Zenith Diet Plan" });
              return;
            } catch (error) {
              if ((error as Error)?.name === "AbortError") return;
            }
          }
          await createLink();
        } else {
          const result = await ZenithSteps.saveDietPdf({ base64: pdf.base64 });
          if (result?.downloads) setMessage("Diet plan saved to Downloads.");
        }
        return;
      }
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
      if (android) await createLink();
      else setMessage("Could not save the PDF. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
      {android && pdf && (
        <button type="button" disabled={busy} onClick={() => download(true)} className={button}>
          <Share2 size={16} /> Share PDF
        </button>
      )}
      <button type="button" disabled={busy || (!pdf && !message)} onClick={() => download()} className={button}>
        <Download size={16} />
        {pdf ? (android ? "Save to Files" : "Download PDF") : message ? (android ? "Get PDF link" : "Retry PDF") : "Preparing PDF..."}
      </button>
      </div>
      {android && link && (
        <div className="mt-3 space-y-3 rounded-xl bg-white/5 p-4 text-sm">
          <p>Anyone with this link can download your diet PDF for 10 minutes without signing in.</p>
          <div className="flex flex-wrap gap-3">
            <a className={button} href={"whatsapp://send?text=" + encodeURIComponent("Zenith diet PDF (valid for 10 minutes) " + link)}>Share link on WhatsApp</a>
            <button className={button} type="button" onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setMessage("Link copied. Paste it in Chrome to save the PDF or in another app to share.");
              } catch { setMessage("Select and copy the link below."); }
            }}>Copy PDF link</button>
          </div>
          <p>To save, paste the link in Chrome and tap Save PDF.</p>
          <input className="w-full rounded-lg bg-black/30 p-2" aria-label="Temporary PDF link" readOnly value={link} onFocus={e => e.target.select()} />
          <button type="button" disabled={busy} onClick={createLink} className="underline">Get a fresh link</button>
        </div>
      )}
      {message && <p role="status" className="text-sm text-amber-100">{message}</p>}
    </div>
  );
}
