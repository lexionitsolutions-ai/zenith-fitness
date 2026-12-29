BEGIN;
ALTER TABLE "PtPlan" ALTER COLUMN "trainerId" DROP NOT NULL;
DROP INDEX "one_active_pt";
CREATE UNIQUE INDEX "one_active_pt" ON "PtPlan" ("memberId") WHERE "endedAt" IS NULL AND "trainerId" IS NOT NULL;
CREATE UNIQUE INDEX "one_private_log" ON "PtPlan" ("memberId") WHERE "endedAt" IS NULL AND "trainerId" IS NULL;
COMMIT;
