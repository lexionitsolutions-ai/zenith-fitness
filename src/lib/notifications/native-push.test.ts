import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveFcmRegistrationToken } from "./native-push";
import { pushDeviceSchema } from "@/services/notification.service";

const bridge = vi.hoisted(() => ({ platform: "android", available: true, getToken: vi.fn() }));
vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => bridge.platform, isPluginAvailable: () => bridge.available },
  registerPlugin: () => ({ getToken: bridge.getToken }),
}));
vi.mock("@/lib/database/prisma", () => ({ prisma: {} }));
beforeEach(() => { vi.resetAllMocks(); bridge.platform = "android"; bridge.available = true; });

describe("Firebase registration on both native platforms", () => {
  it("preserves Android FCM registration", async () => {
    expect(await resolveFcmRegistrationToken("android-fcm-token")).toBe("android-fcm-token");
    expect(bridge.getToken).not.toHaveBeenCalled();
  });
  it("exchanges the iOS registration callback for Firebase's token", async () => {
    bridge.platform = "ios"; bridge.getToken.mockResolvedValue({ token: "iphone-fcm-token" });
    expect(await resolveFcmRegistrationToken("a".repeat(64))).toBe("iphone-fcm-token");
    expect(bridge.getToken).toHaveBeenCalledOnce();
  });
  it("never saves an APNs token from an older iPhone wrapper as FCM", async () => {
    bridge.platform = "ios"; bridge.available = false;
    expect(await resolveFcmRegistrationToken("a".repeat(64))).toBeNull();
  });
  it("reports Firebase errors without falling back to the APNs token", async () => {
    bridge.platform = "ios"; bridge.getToken.mockRejectedValue(new Error("Firebase not configured"));
    await expect(resolveFcmRegistrationToken("a".repeat(64))).rejects.toThrow("Firebase not configured");
  });
  it("rejects incorrectly labelled iOS APNs tokens on the server", () => {
    expect(pushDeviceSchema.safeParse({ platform: "IOS", provider: "FCM", token: "a".repeat(64) }).success).toBe(false);
    expect(pushDeviceSchema.safeParse({ platform: "IOS", provider: "FCM", token: "native-firebase-token:iphone" }).success).toBe(true);
    expect(pushDeviceSchema.safeParse({ platform: "ANDROID", provider: "FCM", token: "a".repeat(64) }).success).toBe(true);
  });
});
