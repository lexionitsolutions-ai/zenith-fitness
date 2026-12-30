"use client";
import { mealVoiceEnabled } from "@/lib/meal-voice-enabled";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Capacitor, registerPlugin } from "@capacitor/core";
const Widget = registerPlugin<{
  consumeLaunch(): Promise<{ mode: string }>;
  update(value: Record<string, unknown>): Promise<void>;
  clear(): Promise<void>;
}>("ZenithWidget");
let widgetEpoch = 0;
export async function clearNativeWidget() {
  widgetEpoch++;
  if (Capacitor.isPluginAvailable("ZenithWidget")) await Widget.clear();
}
export function WidgetSync() {
  const pathname = usePathname();
  useEffect(() => {
    if (!Capacitor.isPluginAvailable("ZenithWidget")) return;
    let active = true,
      busy = false;
    const launch = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const { mode } = await Widget.consumeLaunch();
        if (!active || (mode !== "voice" && mode !== "meal")) return;
        const voice = mealVoiceEnabled && mode === "voice";
        const target = "/diet-logging?voice=" + (voice ? "1" : "0") + "#log-meal";
        const editor = document.getElementById("log-meal");
        if (editor && location.pathname + location.search === target.split("#")[0]) {
          window.dispatchEvent(new CustomEvent("meal-shortcut", { detail: voice }));
          editor.scrollIntoView();
          return;
        }
        window.location.assign(target);
      } catch {
        /* Older app releases do not expose widget shortcuts. */
      }
    };
    void launch();
    window.addEventListener("focus", launch);
    document.addEventListener("visibilitychange", launch);
    const refresh = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      const epoch = widgetEpoch;
      try {
        const response = await fetch("/api/member/widget", {
          cache: "no-store",
        });
        if (!active || epoch !== widgetEpoch) return;
        if (response.status === 401) {
          await Widget.clear();
          return;
        }
        if (!response.ok) return;
        const result = await response.json();
        if (active && epoch === widgetEpoch) await Widget.update(result.data);
      } catch {
      } finally {
        busy = false;
      }
    };
    window.addEventListener("meal-saved", refresh);
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    const visible = () => void refresh();
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      window.removeEventListener("focus", launch);
      document.removeEventListener("visibilitychange", launch);
      window.removeEventListener("meal-saved", refresh);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [pathname]);
  return null;
}
