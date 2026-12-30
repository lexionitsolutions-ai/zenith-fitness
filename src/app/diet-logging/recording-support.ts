import { Capacitor } from "@capacitor/core";

type Bridge = {
  PluginHeaders?: readonly { name: string; methods: readonly { name: string }[] }[];
};

export function supportsMealRecording(platform = Capacitor.getPlatform(), bridge: Bridge = Capacitor as Bridge) {
  if (platform === "android") return false;
  if (platform === "web") return true;
  // iOS 1.6 and Android 1.0.18 added this method alongside microphone permissions.
  // Never probe older builds with getUserMedia. iOS can terminate the process.
  return bridge.PluginHeaders?.some(plugin =>
    plugin.name === "ZenithWidget" && plugin.methods?.some(method => method.name === "consumeLaunch")
  ) ?? false;
}
