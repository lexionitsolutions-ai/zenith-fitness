"use client";
import { useEffect } from "react";
import { Capacitor, registerPlugin } from "@capacitor/core";
const Widget = registerPlugin<{update(value:Record<string,unknown>):Promise<void>;clear():Promise<void>}>("ZenithWidget");
export async function clearNativeWidget() { if(Capacitor.isPluginAvailable("ZenithWidget")) await Widget.clear(); }
export function WidgetSync() {
 useEffect(()=>{
  if(!Capacitor.isPluginAvailable("ZenithWidget")) return;
  let active=true, busy=false;
  const refresh=async()=>{if(busy || document.visibilityState!=="visible")return;busy=true;try{const response=await fetch("/api/member/widget",{cache:"no-store"});if(!active)return;if(response.status===401){await Widget.clear();return;}if(!response.ok)return;const result=await response.json();if(active)await Widget.update(result.data);}catch{}finally{busy=false;}};
  void refresh();const timer=setInterval(()=>void refresh(),30000);const visible=()=>void refresh();document.addEventListener("visibilitychange",visible);
  return()=>{active=false;clearInterval(timer);document.removeEventListener("visibilitychange",visible);};
 },[]);return null;
}
