import { z } from "zod";
import { requireActiveRole } from "@/lib/auth/authorize";
import { AppError, apiError } from "@/lib/errors";
import { getRenewalReminderHistory } from "@/services/renewal-reminder-history.service";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    await requireActiveRole(["ADMIN"]);
    const params = new URL(req.url).searchParams;
    const input = z.object({ search: z.string().trim().max(120), page: z.coerce.number().int().min(1).max(100_000) }).safeParse({ search: params.get("search") ?? "", page: params.get("page") ?? 1 });
    if (!input.success) throw new AppError("INVALID_FILTER", "Use a valid member search and page number.");
    return Response.json({ success: true, data: await getRenewalReminderHistory(input.data.search, input.data.page) });
  } catch (error) { return apiError(error); }
}
