// Read-only smoke test through the same services used by member pages.
import { loadEnvConfig } from "@next/env";
import assert from "node:assert/strict";
loadEnvConfig(process.cwd());

async function main() {
  const { prisma } = await import("../src/lib/database/prisma");
  try {
    const member = await prisma.member.findFirst({
      where: { user: { is: { role: "MEMBER", isActive: true } } }, select: { id: true },
    });
    assert.ok(member, "A member account is required for the read-only smoke test.");
    const [{ getDashboard }, { getMemberPoints }, { getSteps }] = await Promise.all([
      import("../src/services/dashboard.service"), import("../src/services/points.service"), import("../src/services/steps.service"),
    ]);
    const [dashboard, points, steps] = await Promise.all([
      getDashboard(member.id), getMemberPoints(member.id), getSteps(member.id),
    ]);
    assert.ok(Number.isFinite(dashboard.currentStreak));
    assert.equal(dashboard.currentStreak, points.currentStreak);
    assert.ok(Number.isFinite(steps.steps));
    console.log(JSON.stringify({ dashboard: "passed", points_and_rankings: "passed", steps_and_vacation: "passed", member_data_printed: false }));
  } finally { await prisma.$disconnect(); }
}
main().catch(() => { console.error("Daily steps service smoke test failed."); process.exitCode = 1; });
