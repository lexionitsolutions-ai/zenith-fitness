"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff } from "lucide-react";

export function QrScanner({ onScan, blocked }: { onScan: (token: string) => void; blocked: boolean }) {
  const latest = useRef({ onScan, blocked });
  useEffect(() => { latest.current = { onScan, blocked }; }, [onScan, blocked]);
  const queue = useRef(Promise.resolve());
  const [active, setActive] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let reader: import("html5-qrcode").Html5Qrcode | undefined;
    let lastCode = "";
    let lastSeen = 0;
    // Serialize camera startup and teardown, including rapid stop/start taps.
    queue.current = queue.current.then(async () => {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import("html5-qrcode");
      if (cancelled) return;
      const instance = new Html5Qrcode("zenith-qr-reader", {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      await instance.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: (width, height) => {
          const side = Math.min(240, Math.floor(Math.min(width, height) * 0.85));
          return { width: side, height: side };
        } },
        (value) => {
          if (cancelled) return;
          const now = performance.now();
          const repeated = value === lastCode && now - lastSeen < 1500;
          if (repeated) lastSeen = now;
          if (repeated || latest.current.blocked) return;
          lastCode = value;
          lastSeen = now;
          latest.current.onScan(value);
        },
        () => {}
      );
      reader = instance;
    }).catch(() => {
      if (cancelled) return;
      setMessage("Unable to start camera. Check camera permission and try again.");
      setActive(false);
    });
    return () => {
      cancelled = true;
      queue.current = queue.current.then(async () => {
        if (!reader) return;
        await reader.stop();
        reader.clear();
      }).catch(() => {});
    };
  }, [active]);

  return (
    <div className="mt-4">
      <div id="zenith-qr-reader" className="min-h-64 overflow-hidden rounded-2xl bg-black/25 text-black" />
      <button type="button" onClick={() => { setMessage(""); setActive(!active); }} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white/10 font-bold">
        {active ? <CameraOff size={18} /> : <Camera size={18} />}
        {active ? "Stop camera" : "Start back camera"}
      </button>
      {message && <p className="mt-2 text-sm text-amber-200">{message}</p>}
    </div>
  );
}
