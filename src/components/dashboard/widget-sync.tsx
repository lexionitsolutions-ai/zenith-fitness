"use client";
import { mealVoiceEnabled } from "@/lib/meal-voice-enabled";
import { useEffect, useState } from "react";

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
  useEffect(() => {
    if (!Capacitor.isPluginAvailable("ZenithWidget")) return;
    let active = true,
      busy = false;
    let reading = false;
    const launch = async () => {
      if (
        reading ||
        document.visibilityState !== "visible" ||
        location.pathname === "/"
      )
        return;
      reading = true;
      try {
        const { mode } = await Widget.consumeLaunch();
        if (!active || (mode !== "voice" && mode !== "meal")) return;
        const voice =
          mealVoiceEnabled &&
          mode === "voice" &&
          Capacitor.getPlatform() !== "android";
        const target =
          "/diet-logging?voice=" + (voice ? "1" : "0") + "#log-meal";
        const editor = document.getElementById("log-meal");
        if (
          editor &&
          location.pathname === "/diet-logging" &&
          !new URLSearchParams(location.search).has("day")
        ) {
          history.replaceState(history.state, "", "/diet-logging#log-meal");
          window.dispatchEvent(
            new CustomEvent("meal-shortcut", { detail: voice }),
          );
          editor.scrollIntoView();
          return;
        }
        if (voice) sessionStorage.setItem("mealVoiceTap", String(Date.now()));
        window.location.assign(target);
      } catch {
        /* Older app releases do not expose widget shortcuts. */
      } finally {
        reading = false;
      }
    };
    // UIKit can deliver the URL after focus, including on a cold launch.
    const poll = setInterval(launch, 1000);
    window.addEventListener("pageshow", launch);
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
    window.addEventListener("meal-permission-granted", refresh);
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    const visible = () => void refresh();
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(poll);
      window.removeEventListener("pageshow", launch);
      active = false;
      window.removeEventListener("focus", launch);
      document.removeEventListener("visibilitychange", launch);
      window.removeEventListener("meal-saved", refresh);
      window.removeEventListener("meal-permission-granted", refresh);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  return null;
}

export function VoiceMealLink() {
  const [visible, setVisible] = useState(false);
  useEffect(() => setVisible(Capacitor.getPlatform() !== "android"), []);
  if (!visible) return null;
  return (
    <a
      href="/diet-logging?voice=1#log-meal"
      onClick={() => sessionStorage.setItem("mealVoiceTap", String(Date.now()))}
    >
      Voice log
    </a>
  );
}
