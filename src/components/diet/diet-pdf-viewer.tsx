"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, X } from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

const action = "inline-flex h-11 min-w-11 items-center justify-center rounded-xl bg-white/10 text-white disabled:opacity-30";

export function DietPdfViewer({ file, onClose }: { file: File; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [width, setWidth] = useState(0);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const modal = dialog.current!;
    const area = frame.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    modal.showModal();
    const resize = new ResizeObserver(() => setWidth(area.clientWidth));
    resize.observe(area);
    let active = true;
    let task: ReturnType<typeof import("pdfjs-dist").getDocument> | undefined;
    async function load() {
      const source = "/diet-viewer/pdf-4.10.38.js";
      const lib: typeof import("pdfjs-dist") = await import(/* webpackIgnore: true */ source);
      lib.GlobalWorkerOptions.workerSrc = "/diet-viewer/pdf.worker-4.10.38.js";
      const data = await file.arrayBuffer();
      if (!active) return;
      task = lib.getDocument({ data, isEvalSupported: false });
      const doc = await task.promise;
      if (active) setPdf(doc);
    }
    load().catch(() => { if (active) setError(true); });
    return () => {
      active = false;
      resize.disconnect();
      void task?.destroy();
      modal.close();
      document.body.style.overflow = previous;
    };
  }, [file]);

  useEffect(() => {
    if (!pdf || !width) return;
    let active = true;
    let render: RenderTask | undefined;
    setLoading(true);
    frame.current!.scrollTo(0, 0);
    pdf.getPage(page).then(async sheet => {
      if (!active) return;
      const surface = canvas.current!;
      const pixels = width * zoom / 100;
      const resolution = Math.min(2000, pixels * Math.min(2.5, window.devicePixelRatio));
      const viewport = sheet.getViewport({ scale: resolution / sheet.getViewport({ scale: 1 }).width });
      surface.width = Math.ceil(viewport.width);
      surface.height = Math.ceil(viewport.height);
      surface.style.width = pixels + "px";
      render = sheet.render({ canvasContext: surface.getContext("2d")!, viewport });
      await render.promise;
      if (active) setLoading(false);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; render?.cancel(); };
  }, [pdf, page, width, zoom]);

  return (
    <dialog ref={dialog} aria-label="Diet plan PDF"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onTouchStart={event => event.stopPropagation()}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-[#07110e] p-0 text-white">
      <div className="flex h-full flex-col" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <header className="flex items-center justify-between px-4 py-3">
          <strong className="text-lg text-[#e5c553]">My diet plan</strong>
          <button type="button" aria-label="Close PDF" className={action} onClick={onClose}><X /></button>
        </header>
        <div ref={frame} className="native-scroll min-h-0 flex-1 overflow-auto overscroll-contain bg-black/40">
          {error ? <p role="alert" className="p-6">Could not display the PDF. Close and reopen it to retry.</p>
            : loading && <p role="status" className="p-6">Opening PDF...</p>}
          <canvas ref={canvas} hidden={loading || error} aria-label={"Diet plan page " + page} className="max-w-none bg-white" />
        </div>
        <footer className="flex items-center justify-between gap-1 px-2 py-3">
          <button type="button" aria-label="Previous page" className={action} disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft /></button>
          <span aria-live="polite">{page} / {pdf?.numPages ?? "..."}</span>
          <button type="button" aria-label="Next page" className={action} disabled={!pdf || page >= pdf.numPages} onClick={() => setPage(page + 1)}><ChevronRight /></button>
          <button type="button" aria-label="Zoom out" className={action} disabled={zoom <= 100} onClick={() => setZoom(zoom - 25)}><Minus size={18} /></button>
          <span>{zoom}%</span>
          <button type="button" aria-label="Zoom in" className={action} disabled={zoom >= 250} onClick={() => setZoom(zoom + 25)}><Plus size={18} /></button>
        </footer>
      </div>
    </dialog>
  );
}
