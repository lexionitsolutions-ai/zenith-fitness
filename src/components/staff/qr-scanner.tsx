"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff } from "lucide-react";

export function QrScanner({
  onScan,
  blocked,
}: {
  onScan: (token: string) => void;
  blocked: boolean;
}) {
  const latest = useRef({ onScan, blocked });
  useEffect(() => {
    latest.current = { onScan, blocked };
  }, [onScan, blocked]);
  const preview = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const video = preview.current;
    if (!active || !video) return;
    let cancelled = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    let lastCode = "",
      lastSeen = 0;
    function release() {
      window.clearInterval(timer);
      if (stream && video?.srcObject === stream) {
        video.pause();
        video.srcObject = null;
      }
      stream?.getTracks().forEach((track) => track.stop());
      stream = undefined;
    }
    function fail() {
      release();
      if (cancelled) return;
      setMessage(
        "Unable to start camera. Check camera permission and try again.",
      );
      setActive(false);
    }
    async function start(element: HTMLVideoElement) {
      const { default: decode } = await import("jsqr");
      if (cancelled) return;
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      // A permission prompt can outlive the page that requested the stream.
      if (cancelled || !element.isConnected) {
        release();
        return;
      }
      element.srcObject = stream;
      await element.play();
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("No camera canvas");
      timer = window.setInterval(() => {
        if (cancelled || latest.current.blocked || element.readyState < 2)
          return;
        const w = element.videoWidth,
          h = element.videoHeight;
        if (!w || !h) return;
        const scale = Math.min(1, 720 / Math.max(w, h));
        const width = Math.round(w * scale),
          height = Math.round(h * scale);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        ctx.drawImage(element, 0, 0, width, height);
        const value = decode(
          ctx.getImageData(0, 0, width, height).data,
          width,
          height,
        )?.data;
        if (!value) return;
        const now = performance.now();
        const repeated = value === lastCode && now - lastSeen < 1500;
        lastCode = value;
        lastSeen = now;
        if (!repeated) latest.current.onScan(value);
      }, 100);
    }
    // Handle the play promise itself, including removal during camera startup.
    void start(video).catch(fail);
    return () => {
      cancelled = true;
      release();
    };
  }, [active]);

  return (
    <div className="mt-4">
      <div
        id="zenith-qr-reader"
        className="relative min-h-64 w-full min-w-0 max-w-full overflow-hidden rounded-2xl bg-black/25"
      >
        {active && (
          <>
            <video
              ref={preview}
              muted
              playsInline
              aria-label="QR camera preview"
              className="block h-auto w-full min-w-0 max-w-full"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-3/4 max-w-60 -translate-x-1/2 -translate-y-1/2 rounded-2xl border-2 border-white/80"
            />
          </>
        )}
      </div>
      <button
        type="button"
        onClick={() => {
          setMessage("");
          setActive(!active);
        }}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white/10 font-bold"
      >
        {active ? <CameraOff size={18} /> : <Camera size={18} />}
        {active ? "Stop camera" : "Start back camera"}
      </button>
      {message && (
        <p role="alert" className="mt-2 text-sm text-amber-200">
          {message}
        </p>
      )}
    </div>
  );
}
