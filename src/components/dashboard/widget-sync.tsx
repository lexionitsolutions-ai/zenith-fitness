"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Capacitor, registerPlugin } from "@capacitor/core";
const Widget = registerPlugin<{update(value:Record<string,unknown>):Promise<void>;clear():Promise<void>}>("ZenithWidget");
let widgetEpoch = 0;
export async function clearNativeWidget() { widgetEpoch++; if(Capacitor.isPluginAvailable("ZenithWidget")) await Widget.clear(); }
export function WidgetSync() {
 const pathname = usePathname();
 useEffect(()=>{
  if(!Capacitor.isPluginAvailable("ZenithWidget")) return;
  let active=true, busy=false;
  const refresh=async()=>{if(busy || document.visibilityState!=="visible")return;busy=true;const epoch=widgetEpoch;try{const response=await fetch("/api/member/widget",{cache:"no-store"});if(!active || epoch!==widgetEpoch)return;if(response.status===401){await Widget.clear();return;}if(!response.ok)return;const result=await response.json();if(active && epoch===widgetEpoch)await Widget.update(result.data);}catch{}finally{busy=false;}};
  void refresh();const timer=setInterval(()=>void refresh(),30000);const visible=()=>void refresh();document.addEventListener("visibilitychange",visible);
  return()=>{active=false;clearInterval(timer);document.removeEventListener("visibilitychange",visible);};
 },[pathname]);return null;
}
