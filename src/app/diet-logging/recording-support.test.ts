import { expect, it } from "vitest";
import { supportsMealRecording } from "./recording-support";

it.each(["ios", "android"])("requires a microphone-capable %s build", platform => {
  expect(supportsMealRecording(platform, {})).toBe(false);
  const methods = [{ name: "update" }];
  const bridge = { PluginHeaders: [{ name: "ZenithWidget", methods }] };
  expect(supportsMealRecording(platform, bridge)).toBe(false);
  methods.push({ name: "consumeLaunch" });
  expect(supportsMealRecording(platform, bridge)).toBe(platform === "ios");
});
it("keeps browser recording available", () => {
  expect(supportsMealRecording("web", {})).toBe(true);
});
