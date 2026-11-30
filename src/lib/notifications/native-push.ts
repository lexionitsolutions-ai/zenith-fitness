import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export const ZenithMessaging = registerPlugin<{
  getToken(): Promise<{ token: string }>;
  addListener(event: "tokenChanged", listener: (value: { token: string }) => void): Promise<PluginListenerHandle>;
}>("ZenithMessaging");

export const supportsIphoneMessaging = () => Capacitor.getPlatform() === "ios" && Capacitor.isPluginAvailable("ZenithMessaging");

// Capacitor's iOS registration event contains an Apple APNs token. Only
// Firebase's native token may be registered as an FCM device on our backend.
export async function resolveFcmRegistrationToken(registrationToken: string): Promise<string | null> {
  if (Capacitor.getPlatform() === "android") return registrationToken;
  if (!supportsIphoneMessaging()) return null;
  const { token } = await ZenithMessaging.getToken();
  return token;
}
