"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { refreshEstimate } from "./actions";

export function RetryEstimate({
  id,
  planId,
  next,
}: {
  id: string;
  planId: string;
  next: number;
}) {
  const router = useRouter();
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        if (document.visibilityState === "visible") {
          await refreshEstimate(id, planId);
          if (!stopped) router.refresh();
        }
      } catch {
        /* Keep the saved job for a later attempt. */
      } finally {
        if (!stopped) timer = setTimeout(poll, 30000);
      }
    }
    timer = setTimeout(
      poll,
      Math.max(8000, Math.min(3600000, next - Date.now())),
    );
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id, planId, next, router]);
  return null;
}
