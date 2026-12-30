"use client";
import { useEffect, useState } from "react";

export default function SharedDiet() {
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("Preparing PDF...");
  const [file, setFile] = useState<File>();
  useEffect(() => {
    const ticket = location.hash.slice(1);
    let active = true;
    let href = "";
    async function load() {
      if (!ticket) throw Error();
      const response = await fetch("/api/diet-pdf", {
        method: "POST", credentials: "omit", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket }),
      });
      if (!response.ok || response.headers.get("content-type") !== "application/pdf") throw Error();
      const blob = await response.blob();
      if (!active) return;
      history.replaceState(null, "", location.pathname);
      const pdf = new File([blob], "Zenith-Diet-Plan.pdf", { type: "application/pdf" });
      href = URL.createObjectURL(pdf);
      setFile(pdf);
      setUrl(href);
      setMessage("");
    }
    load().catch(() => {
      if (active) setMessage("This link expired or could not be opened. Request a fresh link from the app.");
    });
    return () => { active = false; if (href) URL.revokeObjectURL(href); };
  }, []);
  const button = "inline-block rounded-xl bg-amber-300 px-5 py-3 font-bold text-black";
  return (
    <main className="mx-auto max-w-md space-y-5 px-5 py-16">
      <h1 className="text-2xl font-bold">Zenith diet plan</h1>
      {message && <p role="status">{message}</p>}
      {file && <div className="flex flex-wrap gap-3">
        <a className={button} href={url} download={file.name}>Save PDF</a>
        {navigator.canShare?.({ files: [file] }) && (
          <button className={button} onClick={async () => {
            try { await navigator.share({ files: [file], title: "Zenith Diet Plan" }); }
            catch (error) {
              if ((error as Error)?.name !== "AbortError") setMessage("Save the PDF first, then share it from Files.");
            }
          }}>Share PDF</button>
        )}
      </div>}
    </main>
  );
}
