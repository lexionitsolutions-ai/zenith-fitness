import { vi, expect, it, beforeEach } from "vitest";
const f = vi.hoisted(() => ({
  auth: vi.fn(),
  access: vi.fn(),
  find: vi.fn(),
  extract: vi.fn(),
  save: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getSession: f.auth }));
vi.mock("@/lib/database/prisma", () => ({
  prisma: { ptMeal: { findFirst: f.find } },
}));
vi.mock("@/services/pt-gemini", () => ({
  available: () => true,
  extractFoods: f.extract,
}));
vi.mock("@/services/calorie-log", () => ({
  loggingAccess: f.access,
  calorieSnapshot: async () => ({ calories: 155 }),
}));
vi.mock("../actions", () => ({ save: f.save }));
import { POST } from "./route";
const id = "55555555-aaaa-4ccc-8fff-aaaaaaaaaaaa";
function request(member = "member", body = "voice") {
  return POST(
    new Request("https://zen.test/diet-logging/widget-voice", {
      method: "POST",
      headers: {
        "content-type": "audio/mp4",
        "x-zenith-member": member,
        "x-zenith-meal": id,
      },
      body,
    }),
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  f.auth.mockResolvedValue({ role: "MEMBER", memberId: "member" });
  f.access.mockResolvedValue({ id: "plan" });
  f.save.mockResolvedValue("Saved");
  f.extract.mockResolvedValue({
    transcript: "2 eggs",
    items: [{ quantity: "2", food: "eggs" }],
  });
});
it("saves a valid recording with an idempotency key and returns refreshed calories", async () => {
  expect(await (await request()).json()).toEqual({
    saved: true,
    nutrition: { calories: 155 },
  });
  const form = f.save.mock.calls[0][1];
  expect(form.get("recordingId")).toBe(id);
  expect(form.get("planId")).toBe("plan");
  expect(form.get("description")).toMatch(/^2 egg/i);
});
it("skips transcription and insertion for a repeated stop", async () => {
  f.find.mockResolvedValue({ id });
  expect((await request()).status).toBe(200);
  expect(f.extract).not.toHaveBeenCalled();
  expect(f.save).not.toHaveBeenCalled();
});
it("rejects a stale widget, inactive membership and signed out requests", async () => {
  expect((await request("other")).status).toBe(403);
  f.access.mockResolvedValue(null);
  expect((await request()).status).toBe(403);
  f.auth.mockResolvedValue(null);
  expect((await request()).status).toBe(403);
  expect(f.extract).not.toHaveBeenCalled();
});
it("does not log empty or unintelligible clips", async () => {
  expect((await request("member", "")).status).toBe(400);
  f.extract.mockResolvedValue(null);
  expect((await request()).status).toBe(422);
  expect(f.save).not.toHaveBeenCalled();
});
