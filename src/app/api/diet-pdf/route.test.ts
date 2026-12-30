import { expect, it, vi, afterEach } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), query: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/database/prisma", () => ({ prisma: { $queryRaw: mocks.query } }));
import { POST } from "./route";

function request(body: object) {
  return POST(new Request("https://example.test/api/diet-pdf", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }));
}
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("only issues a link for a signed-in member and limits access to the unchanged PDF for ten minutes", async () => {
  vi.stubEnv("SESSION_SECRET", "test-secret-only");
  mocks.session.mockResolvedValue(null);
  expect((await request({ issue: true })).status).toBe(403);
  mocks.session.mockResolvedValue({ role: "MEMBER", memberId: "member" });
  const row = { id: "plan", plan: "Name: Demo Member\nSuggested Starting Intake: 1750 kcal" };
  mocks.query.mockResolvedValue([row]);
  const { ticket } = await (await request({ issue: true })).json();
  expect(mocks.query.mock.calls[0][1]).toBe("member");
  mocks.session.mockResolvedValue(null);
  const pdf = await request({ ticket });
  expect(pdf.headers.get("content-type")).toBe("application/pdf");
  expect(pdf.headers.get("cache-control")).toContain("no-store");
  const data = Buffer.from(await pdf.arrayBuffer());
  expect(data.subarray(0, 5).toString()).toBe("%PDF-");
  expect(data.subarray(-20).toString()).toContain("%%EOF");
  expect((await request({ ticket: "x" + ticket })).status).toBe(410);
  mocks.query.mockResolvedValueOnce([{ ...row, plan: "updated" }]);
  expect((await request({ ticket })).status).toBe(410);
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(new Date(Date.now() + 601000));
    expect((await request({ ticket })).status).toBe(410);
  } finally { vi.useRealTimers(); }
}, 15000);
