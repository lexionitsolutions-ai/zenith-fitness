BEGIN;
-- CreateTable
CREATE TABLE "PtPlan" (
    "id" UUID NOT NULL,
    "trainerId" UUID NOT NULL,
    "memberId" UUID NOT NULL,
    "started" TEXT NOT NULL,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "PtPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PtTarget" (
    "planId" UUID NOT NULL,
    "day" TEXT NOT NULL,
    "goal" TEXT NOT NULL,
    "kcal" INTEGER NOT NULL,

    CONSTRAINT "PtTarget_pkey" PRIMARY KEY ("planId","day")
);

-- CreateTable
CREATE TABLE "PtMeal" (
    "id" UUID NOT NULL,
    "planId" UUID NOT NULL,
    "day" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "kcal" INTEGER NOT NULL,
    "breakdown" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PtMeal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PtPlan_trainerId_endedAt_idx" ON "PtPlan"("trainerId", "endedAt");

-- CreateIndex
CREATE INDEX "PtPlan_memberId_endedAt_idx" ON "PtPlan"("memberId", "endedAt");

-- CreateIndex
CREATE INDEX "PtMeal_planId_day_idx" ON "PtMeal"("planId", "day");

-- AddForeignKey
ALTER TABLE "PtPlan" ADD CONSTRAINT "PtPlan_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PtPlan" ADD CONSTRAINT "PtPlan_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PtTarget" ADD CONSTRAINT "PtTarget_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PtPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PtMeal" ADD CONSTRAINT "PtMeal_planId_fkey" FOREIGN KEY ("planId") REFERENCES "PtPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE UNIQUE INDEX "one_active_pt" ON "PtPlan" ("memberId") WHERE "endedAt" IS NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'zenith_app_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON "PtPlan", "PtTarget" TO zenith_app_runtime;
    GRANT SELECT, INSERT, UPDATE, DELETE ON "PtMeal" TO zenith_app_runtime;
  END IF;
END $$;
COMMIT;
