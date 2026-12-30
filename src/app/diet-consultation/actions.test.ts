import { beforeEach, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({
  appLoginAlias: { findUnique: vi.fn() },
  member: { findFirst: vi.fn() },
  user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  ptPlan: { findFirst: vi.fn() },
  ptTarget: { upsert: vi.fn() },
  pushDevice: { findFirst: vi.fn() },
  notificationDelivery: { create: vi.fn() },
  $transaction: vi.fn(),
  $executeRaw: vi.fn(),
}));
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (k: string, v: string) => jar.set(k, v),
    get: (k: string) => ({ value: jar.get(k) }),
  }),
}));
vi.mock("@/lib/database/prisma", () => ({ prisma: db }));
vi.mock("@/lib/auth/session", () => ({ createSession: vi.fn() }));
vi.mock("@/lib/auth/authorize", () => ({
  requireActiveRole: async () => ({ userId: "admin", memberId: "profile" }),
}));
vi.mock("@/services/diet-request", () => ({ pendingRequest: vi.fn(), consultationProfile: async () => ({ eligible: true }) }));
vi.mock("@/services/notification.service", () => ({
  sendPendingNotifications: vi.fn(),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: (fn: () => Promise<void>) => fn() }));
import { createSession } from "@/lib/auth/session";
import { pendingRequest } from "@/services/diet-request";
import { sendPendingNotifications } from "@/services/notification.service";
import { requestDiet, registerInquiry, signInInquiry, sendDiet } from "./actions";
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ success: true })));
  jar.clear();
  db.$transaction.mockImplementation((fn) => fn(db));
  db.user.create.mockResolvedValue({ id: "login", memberId: "profile" });
  db.$executeRaw.mockResolvedValue(1);
});
function demo() {
  const form = new FormData();
  const values = {
    fullName: "Demo Shah",
    mobileNumber: "9876500001",
    area: "Tarabai Park",
    age: "30",
    gender: "Female",
    height: "165",
    currentWeight: "65",
    targetWeight: "65",
    goal: "Maintenance",
    goalTimeline: "3 months",
    activityLevel: "Lightly Active",
    currentWorkout: "Walking",
    stressLevel: "Low",
    dietType: "Vegetarian",
    medicalHistory: "None",
    sugarIntake: "Low",
    outsideFoodFrequency: "Rarely",
    planType: "Maintenance Plan",
    preferredCuisine: "Maharashtrian",
    budget: "Medium Budget",
    mealFrequency: "3 Meals",
  };
  for (const [k, v] of Object.entries(values)) form.set(k, v);
  return form;
}
it("saves a private consultation without a gym number, active QR or membership", async () => {
  expect(await registerInquiry(demo())).toEqual({ error: "" });
  const profile = db.user.create.mock.calls[0][0].data.member.create;
  expect(profile.admissionId).toBe("inquiry:" + profile.id);
  expect(profile.qrCodeActive).toBe(false);
  expect(profile.memberships).toBeUndefined();
  const answers = JSON.parse(db.$executeRaw.mock.calls[0][2]);
  expect(answers.area).toBe("Tarabai Park");
  expect(answers.password).toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(vi.mocked(fetch).mock.calls[0][0]).toMatch(
    /^https:\/\/script.google.com\//,
  );
  const payload = vi.mocked(fetch).mock.calls[0][1]?.body as URLSearchParams;
  expect(payload.get("area")).toBe("Tarabai Park");
  expect(payload.has("password")).toBe(false);
  expect(createSession).toHaveBeenCalledWith({
    userId: "login",
    memberId: "profile",
    role: "MEMBER",
    onboardingRequired: false,
  });
});
it("does not sign in an existing number or accept missing answers", async () => {
  const form = demo();
  form.delete("goal");
  expect((await registerInquiry(form)).error).toBeTruthy();
  db.user.findUnique.mockResolvedValue({ id: "existing" });
  expect((await registerInquiry(demo())).error).toContain("already registered");
  expect(db.$transaction).not.toHaveBeenCalled();
  expect(createSession).not.toHaveBeenCalled();
});
it.each(["inquiry:profile", "ZF-DEMO"])(
  "queues only the recipient's latest device for %s",
  async (admissionId) => {
    vi.mocked(pendingRequest).mockResolvedValue({
      id: "request",
      fullName: "Demo Shah",
      admissionId,
      answers: {},
      createdAt: new Date(),
    });
    db.pushDevice.findFirst.mockResolvedValue({ id: "phone", userId: "login" });
    const form = new FormData();
    form.set("id", "request");
    form.set("verified", "yes");
    form.set("plan", "Client Name: Demo Shah\nClient ID: WRONG");
    await sendDiet("", form);
    expect(db.pushDevice.findFirst.mock.calls[0][0]).toMatchObject({
      where: { isActive: true, user: { member: { admissionId } } },
      orderBy: [{ lastSeenAt: "desc" }, { id: "asc" }],
    });
    expect(db.notificationDelivery.create.mock.calls[0][0].data).toMatchObject({
      userId: "login",
      pushDeviceId: "phone",
      title: "Your diet plan is ready",
    });
    expect(sendPendingNotifications).toHaveBeenCalledWith(1, [
      db.notificationDelivery.create.mock.calls[0][0].data.id,
    ]);
    expect(db.$executeRaw.mock.calls[0][1]).not.toContain("inquiry:");
    db.$executeRaw.mockResolvedValue(0);
    await sendDiet("", form);
    expect(db.notificationDelivery.create).toHaveBeenCalledTimes(1);
  },
);

it("allows passwordless return only on the remembered browser for the matching inquiry", async () => {
  const user = {
    id: "login",
    memberId: "profile",
    member: { admissionId: "inquiry:profile" },
    pinHash: "test-hash",
    mobileNumber: "+919876500001",
    role: "MEMBER",
    isActive: true,
  };
  db.user.create.mockResolvedValue(user);
  await registerInquiry(demo());
  vi.mocked(createSession).mockClear();
  const form = new FormData();
  form.set("mobile", "9876500001");
  for (const changed of [
    { role: "ADMIN" },
    { isActive: false },
    { member: { admissionId: "ZF1" } },
    { pinHash: "reset" },
    { id: "other" },
    { mustChangePassword: true },
    { lockedUntil: new Date(Date.now() + 60000) },
  ]) {
    db.user.findUnique.mockResolvedValue({ ...user, ...changed });
    expect((await signInInquiry(form)).error).toBeTruthy();
  }
  expect(createSession).not.toHaveBeenCalled();
  db.user.findUnique.mockResolvedValue(user);
  expect((await signInInquiry(form)).error).toBe("");
  jar.clear();
  expect((await signInInquiry(form)).error).toBeTruthy();
  expect(createSession).toHaveBeenCalledTimes(1);
});

it("exports a member consultation only once when submitted twice", async () => {
  const form = demo();
  form.delete("area");
  form.set("password", "private");
  db.$executeRaw.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
  expect(await requestDiet(form)).toEqual({ created: true });
  expect(await requestDiet(form)).toEqual({ created: false });
  expect(fetch).toHaveBeenCalledTimes(1);
  const body = vi.mocked(fetch).mock.calls[0][1]?.body as URLSearchParams;
  expect(Object.fromEntries(body)).toEqual(JSON.parse(db.$executeRaw.mock.calls[0][2]));
  expect(body.has("password")).toBe(false);
});
