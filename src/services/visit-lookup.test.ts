import { expect, it, vi } from "vitest";
import { findMemberForDailyVisit, indiaBusinessDate } from "./points.service";

const findFirst = vi.hoisted(() => vi.fn());
vi.mock("@/lib/database/prisma", () => ({ prisma: { member: { findFirst } } }));

it.each([null, 0, 5])("returns today's visit points (%s) for the exact QR", async (points) => {
  const qrToken = "11111111-2222-4333-8444-555555555555";
  findFirst.mockResolvedValueOnce({
    qrToken, qrCodeActive: true, fullName: "Test", admissionId: "ZF-1",
    pointTransactions: points === null ? [] : [{ points }],
  });
  expect((await findMemberForDailyVisit(qrToken)).visitPoints).toBe(points);
  expect(findFirst).toHaveBeenLastCalledWith({
    where: { qrToken },
    select: expect.objectContaining({
      pointTransactions: expect.objectContaining({
        where: { businessDate: indiaBusinessDate(), transactionType: "DAILY_VISIT" },
      }),
    }),
  });
});
