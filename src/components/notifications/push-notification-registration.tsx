"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { safeLocalStorage } from "@/lib/browser-storage";
import { Capacitor } from "@capacitor/core";
import type { Token } from "@capacitor/push-notifications";
import type { PluginListenerHandle } from "@capacitor/core";
import { resolveFcmRegistrationToken, supportsIphoneMessaging, ZenithMessaging } from "@/lib/notifications/native-push";

const registeredTokenKey = "zenith.pushToken";
const androidChannelId = "zenith_updates";

async function ensureAndroidNotificationChannel() {
  if (Capacitor.getPlatform() !== "android") return;

  const { PushNotifications } = await import("@capacitor/push-notifications");
  await PushNotifications.createChannel({
    id: androidChannelId,
    name: "Zenith Updates",
    description: "Membership, workout, points, and gym updates from Zenith Fitness.",
    importance: 4,
    visibility: 1,
    lights: true,
    lightColor: "#e5c553",
    vibration: true,
  });
}

async function saveToken(token: string) {
  const platform = Capacitor.getPlatform() === "ios" ? "IOS" : "ANDROID";

  const response = await fetch("/api/member/notifications/devices", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      token,
      platform,
      provider: "FCM",
    }),
  });

  if (!response.ok) throw new Error("Could not register push notification token.");
  safeLocalStorage.setItem(registeredTokenKey, token);
  console.info("[push] device token registered");
}

export async function unregisterPushNotifications() {
  const token = safeLocalStorage.getItem(registeredTokenKey);
  if (!token) return;

  await fetch("/api/member/notifications/devices", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token }),
  });
  safeLocalStorage.removeItem(registeredTokenKey);
}

export function PushNotificationRegistration() {
  // The root layout stays mounted when login navigates to the dashboard.
  const path = usePathname();
  const canRegister = Boolean(path && path !== "/" && !/^\/(login|signup|reset-password)(\/|$)/.test(path));
  useEffect(() => {
    if (!canRegister || !Capacitor.isNativePlatform()) return;

    let active = true;
    const listeners: PluginListenerHandle[] = [];

    async function keep(listener: Promise<PluginListenerHandle>) {
      const handle = await listener;
      if (!active) await handle.remove();
      else listeners.push(handle);
    }

    async function register() {
      // Web users never download the native notification bridge.
      const { PushNotifications } = await import("@capacitor/push-notifications");
      if (!active) return;
      if (Capacitor.getPlatform() === "ios" && !supportsIphoneMessaging()) {
        console.info("[push] install the updated iPhone app to enable Firebase notifications");
        return;
      }
      const permissions = await PushNotifications.requestPermissions();
      if (!active) return;
      if (permissions.receive !== "granted") {
        console.info("[push] notification permission not granted", permissions.receive);
        return;
      }

      await ensureAndroidNotificationChannel();

      await keep(PushNotifications.addListener("registration", (token: Token) => {
        if (!active) return;
        void resolveFcmRegistrationToken(token.value).then(fcmToken => {
          if (active && fcmToken) return saveToken(fcmToken);
        }).catch(console.error);
      }));

      if (supportsIphoneMessaging()) await keep(ZenithMessaging.addListener("tokenChanged", ({ token }) => {
        if (active) void saveToken(token).catch(console.error);
      }));

      await keep(PushNotifications.addListener("registrationError", (error) => {
        console.error("[push] registration failed", error);
      }));

      await keep(PushNotifications.addListener("pushNotificationReceived", (notification) => {
        console.info("[push] notification received", notification);
      }));

      if (active) await PushNotifications.register();
    }

    void register().catch(error => {
      console.error(error);
      for (const listener of listeners.splice(0)) void listener.remove();
    });

    return () => {
      active = false;
      for (const listener of listeners.splice(0)) void listener.remove();
    };
  }, [canRegister]);

  return null;
}
