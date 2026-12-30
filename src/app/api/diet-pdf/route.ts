import { readFile } from "node:fs/promises";
﻿import { createHash } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/database/prisma";
import { parsePlan } from "@/lib/diet-plan";
import { dietDocument } from "@/lib/diet-pdf";

const headers = { "Cache-Control": "private, no-store" };
const audience = "zenith-diet-pdf";
const digest = (text: string) => createHash("sha256").update(text).digest("hex");

export async function POST(req: Request) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || req.headers.get("content-type") !== "application/json")
    return new Response(null, { status: 400, headers });
  const key = createHash("sha256").update(audience + ":" + secret).digest();
  const body = await req.json().catch(() => null);
  if (body?.issue === true) {
    const session = await getSession();
    if (session?.role !== "MEMBER" || !session.memberId || session.onboardingRequired)
      return new Response(null, { status: 403, headers });
    const [row] = await prisma.$queryRaw<{ id: string; plan: string }[]>
      `SELECT id, plan FROM zenith_app."DietConsultation" WHERE "memberId"=${session.memberId}::uuid AND "sentAt" IS NOT NULL ORDER BY "sentAt" DESC LIMIT 1`;
    if (!row?.plan) return new Response(null, { status: 404, headers });
    const ticket = await new EncryptJWT({ hash: digest(row.plan) })
      .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
      .setSubject(row.id).setAudience(audience).setIssuedAt().setExpirationTime("10m").encrypt(key);
    return Response.json({ ticket }, { headers });
  }
  const invalid = () => new Response(null, { status: 410, headers });
  if (typeof body?.ticket !== "string" || body.ticket.length > 1024) return invalid();
  const result = await jwtDecrypt(body.ticket, key, {
    audience, keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"],
    requiredClaims: ["exp", "sub"], maxTokenAge: "10m",
  }).catch(() => null);
  if (!result) return invalid();
  const [row] = await prisma.$queryRaw<{ plan: string }[]>
    `SELECT plan FROM zenith_app."DietConsultation" WHERE id=${result.payload.sub}::uuid AND "sentAt" IS NOT NULL`;
  if (!row?.plan || digest(row.plan) !== result.payload.hash) return invalid();
  const [pdf, fonts] = await Promise.all([import("pdfmake/build/pdfmake"), import("pdfmake/build/vfs_fonts")]);
  const logo = await readFile(process.cwd() + "/public/brand/zenith-fitness-logo.png");
  const doc = pdf.default.createPdf(dietDocument(parsePlan(row.plan), "data:image/png;base64," + logo.toString("base64")), undefined, undefined,
    fonts.default as unknown as Record<string, string>);
  const bytes = await new Promise<Uint8Array>((resolve) => doc.getBuffer(resolve));
  return new Response(new Uint8Array(bytes), { headers: {
    ...headers, "Content-Type": "application/pdf",
    "Content-Disposition": 'attachment; filename="Zenith-Diet-Plan.pdf"',
  } });
}
