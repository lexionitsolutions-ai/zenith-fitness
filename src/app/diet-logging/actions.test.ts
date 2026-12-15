vi.mock("@/services/pt-custom", () => ({ customFoods: async () => [] }));
import { it, expect, vi, beforeEach } from "vitest";
import { save } from "./actions";
import { today } from "./dates";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  create: vi.fn(),
  findMember: vi.fn(),
  update: vi.fn(),
  findUniqueOrThrow: vi.fn(),
}));
vi.mock("@/lib/auth/authorize", () => ({ requireActiveRole: mocks.auth }));
vi.mock("@/lib/database/prisma", () => ({
  prisma: { ptPlan: mocks, member: { findUniqueOrThrow: mocks.findMember } },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
beforeEach(() => vi.clearAllMocks());
function submit(fields: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries({ planId: "plan", ...fields }))
    data.set(k, v);
  return save("", data);
}
it("limits target changes to active plans owned by the trainer", async () => {
  mocks.auth.mockResolvedValue({ role: "STAFF", userId: "trainer" });
  expect(
    await submit({
      op: "update",
      goal: "Muscle Gain",
      kcal: "2250",
      trainerId: "other",
    }),
  ).toBe("Saved");
  expect(mocks.update).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: "plan", trainerId: "trainer", endedAt: null },
      data: {
        targets: {
          upsert: expect.objectContaining({
            where: { planId_day: { planId: "plan", day: today() } },
          }),
        },
      },
    }),
  );
});
it("uses the authenticated member and server-calculated calories", async () => {
  mocks.auth.mockResolvedValue({ role: "MEMBER", memberId: "member" });
  expect(
    await submit({
      op: "meal",
      day: today(),
      description: "2 roti",
      kcal: "1",
      memberId: "other",
    }),
  ).toBe("Saved");
  expect(mocks.update).toHaveBeenCalledWith({
    where: { id: "plan", memberId: "member", endedAt: null },
    data: { meals: { create: expect.objectContaining({ kcal: 210 }) } },
  });
});
it("blocks member reassignment and historical edits", async () => {
  mocks.auth.mockResolvedValue({ role: "MEMBER", memberId: "member" });
  await submit({ op: "remove" });
  await submit({
    op: "meal",
    day: "2001-01-01",
    mealId: "old",
    description: "1 roti",
  });
  expect(mocks.update).not.toHaveBeenCalled();
});

it.each(["ZF-24", "HH-24", "DC-24", "PT-24", "ZF-20261213-0066"])(
  "assigns only the chosen ID %s",
  async (admissionId) => {
    mocks.auth.mockResolvedValue({ role: "STAFF", userId: "trainer" });
    mocks.findMember.mockResolvedValue({ id: "selected" });
    expect(
      await submit({
        op: "assign",
        memberId: "selected",
        admissionId,
        goal: "Weight Loss",
        kcal: "2200",
      }),
    ).toBe("Saved");
    expect(mocks.findMember).toHaveBeenCalledWith({
      where: { admissionId, id: "selected" },
      select: { id: true },
    });
    expect(mocks.create).toHaveBeenCalledWith({
      data: {
        memberId: "selected",
        trainerId: "trainer",
        started: today(),
        targets: { create: { day: today(), goal: "Weight Loss", kcal: 2200 } },
      },
    });
  },
);
