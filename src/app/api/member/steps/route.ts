import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { AppError, apiError } from "@/lib/errors";
import { getSteps, setVacation, syncSteps } from "@/services/steps.service";

const readings = z.object({ memberId: z.string().uuid(), readings: z.array(z.object({ businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), steps: z.number().int().min(0).max(150000) }).strict()).min(1).max(7) }).strict();
const vacation = z.object({ active: z.boolean(), location: z.string().trim().max(100).default("") }).strict();

async function member() {
  const session = await getSession();
  if (!session?.memberId || session.role !== "MEMBER") throw new AppError("UNAUTHORIZED", "Member authentication required.", 401);
  return session.memberId;
}

const failure = (error: unknown) => apiError(error instanceof z.ZodError || error instanceof SyntaxError
  ? new AppError("INVALID_INPUT", "Check the step totals or vacation destination and try again.") : error);

export async function GET() {
  try { return Response.json({ success: true, data: await getSteps(await member()) }, { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    const memberId = await member();
    const value = readings.parse(await request.json());
    if (value.memberId !== memberId) throw new AppError("ACCOUNT_CHANGED", "Reopen the step counter for this account.", 409);
    return Response.json({ success: true, data: await syncSteps(memberId, value.readings) });
  } catch (error) { return failure(error); }
}

export async function PATCH(request: Request) {
  try {
    const memberId = await member();
    const value = vacation.parse(await request.json());
    return Response.json({ success: true, data: await setVacation(memberId, value.active, value.location) });
  } catch (error) { return failure(error); }
}
