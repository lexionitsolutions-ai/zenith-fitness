ALTER TYPE "PointTransactionType" ADD VALUE IF NOT EXISTS 'STEP_ACTIVITY';
CREATE INDEX "PointTransaction_memberId_businessDate_transactionType_idx" ON "PointTransaction"("memberId", "businessDate", "transactionType");

CREATE TABLE "MemberStepDay" (
  "memberId" uuid NOT NULL REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "businessDate" date NOT NULL,
  "steps" integer NOT NULL DEFAULT 0 CHECK ("steps" BETWEEN 0 AND 150000),
  "updatedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("memberId", "businessDate")
);
CREATE TABLE "MemberVacation" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "memberId" uuid NOT NULL REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "location" text NOT NULL CHECK (length(trim("location")) BETWEEN 1 AND 100),
  "startedAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" timestamp(3),
  CHECK ("endedAt" IS NULL OR "endedAt" >= "startedAt")
);
CREATE INDEX "MemberVacation_memberId_startedAt_idx" ON "MemberVacation"("memberId", "startedAt");
CREATE UNIQUE INDEX "MemberVacation_one_active" ON "MemberVacation"("memberId") WHERE "endedAt" IS NULL;
REVOKE ALL ON "MemberStepDay", "MemberVacation" FROM PUBLIC;
DO $$ DECLARE runtime_role text; BEGIN
 FOR runtime_role IN SELECT rolname FROM pg_roles WHERE rolcanlogin AND NOT rolsuper
  AND rolname NOT IN ('anon','authenticated','authenticator')
  AND has_schema_privilege(rolname,current_schema(),'USAGE')
  AND has_table_privilege(rolname,'"User"','SELECT')
  AND has_table_privilege(rolname,'"User"','INSERT')
  AND has_table_privilege(rolname,'"User"','UPDATE') LOOP
  EXECUTE format('GRANT SELECT,INSERT,UPDATE,DELETE ON "MemberStepDay","MemberVacation" TO %I',runtime_role);
 END LOOP;
END $$;
