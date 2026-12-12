import { beforeEach, describe, expect, it, vi } from "vitest";
import { nativeStepPlatform, supportsNativeSteps, stopStepTracking, stepPlatformCopy } from "./native";

const bridge = vi.hoisted(() => ({ platform: "web", available: false, widgetAvailable: false, stop: vi.fn(), clear: vi.fn() }));
vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => bridge.platform, isPluginAvailable: (name: string) => name === "ZenithWidget" ? bridge.widgetAvailable : bridge.available },
  registerPlugin: (name: string) => name === "ZenithWidget" ? { clear: bridge.clear } : { stop: bridge.stop },
}));
beforeEach(() => { vi.clearAllMocks(); bridge.platform = "web"; bridge.available = false; bridge.widgetAvailable = false; });

describe("native step platform routing", () => {
  it("clears the widget as well as stopping steps when both native plugins are available", async () => {
    bridge.platform = "android"; bridge.available = true; bridge.widgetAvailable = true;
    await stopStepTracking();
    expect(bridge.clear).toHaveBeenCalledOnce();
    expect(bridge.stop).toHaveBeenCalledOnce();
  });
  it.each(["ios", "android"])("enables the registered bridge on %s", async platform => {
    bridge.platform = platform; bridge.available = true;
    expect(supportsNativeSteps()).toBe(true); expect(nativeStepPlatform()).toBe(platform);
    await stopStepTracking(); expect(bridge.stop).toHaveBeenCalledOnce();
  });
  it.each(["ios", "android", "web"])("keeps older wrappers and web on %s out of native calls", async platform => {
    bridge.platform = platform;
    expect(supportsNativeSteps()).toBe(false);
    await stopStepTracking(); expect(bridge.stop).not.toHaveBeenCalled();
  });
  it("doesn't treat a browser's plugin name as native step support", () => {
    bridge.available = true;
    expect(supportsNativeSteps()).toBe(false);
  });
  it("uses iPhone permissions, sync timing and Photos copy on iOS", () => {
    const copy = stepPlatformCopy("ios");
    expect(copy.permissionHelp).toContain("Motion & Fitness");
    expect(copy.trackingStatus).toContain("when you open Zenith");
    expect(copy.savedImage).toContain("Photos");
    expect(copy.savedImage).not.toContain("Pictures / Zenith");
    expect(stepPlatformCopy("android").savedImage).toContain("Pictures / Zenith");
  });
});
