import { clearNativeWidget } from "@/components/dashboard/widget-sync";
import { Capacitor, registerPlugin } from "@capacitor/core";

export type NativeStepState = {
  available: boolean;
  enabled: boolean;
  permitted: boolean;
  steps: number;
  businessDate: string;
  lastSyncedAt: number;
  memberId?: string;
};

export const ZenithSteps = registerPlugin<{
  getState(): Promise<NativeStepState>;
  start(options: { memberId: string; requestPermission: boolean }): Promise<NativeStepState>;
  stop(): Promise<void>;
  saveDietPdf(options: { base64: string }): Promise<{ downloads?: boolean } | void>;
  shareStory(options: { base64: string }): Promise<void>;
  saveStory(options: { base64: string }): Promise<void>;
}>("ZenithSteps");

export type NativeStepPlatform = "android" | "ios";

export function nativeStepPlatform(): NativeStepPlatform | null {
  const platform = Capacitor.getPlatform();
  return (platform === "android" || platform === "ios") && Capacitor.isPluginAvailable("ZenithSteps") ? platform : null;
}

export const supportsNativeSteps = () => nativeStepPlatform() !== null;

export function stepPlatformCopy(platform: NativeStepPlatform | null) {
  return platform === "ios" ? {
    permissionHelp: "Allow Zenith in Settings > Privacy & Security > Motion & Fitness to count steps.",
    trackingStatus: "iPhone step tracking enabled. Syncs when you open Zenith or iOS allows a background refresh. Keep your phone with you.",
    savedImage: "Saved to Photos. Add it to your Instagram Story.",
  } : {
    permissionHelp: "Allow Physical activity in Android settings to count steps.",
    trackingStatus: "Counting in the background. Keep your phone with you.",
    savedImage: "Saved to Pictures / Zenith. Add it to your Instagram Story.",
  };
}

export async function stopStepTracking() {
  await Promise.all([
    clearNativeWidget(),
    supportsNativeSteps() ? ZenithSteps.stop() : undefined,
  ]);
}
