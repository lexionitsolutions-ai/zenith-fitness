BEGIN;
CREATE TABLE "DietConsultation" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "memberId" uuid NOT NULL REFERENCES "Member"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "answers" jsonb NOT NULL,
  "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
  "plan" text,
  "sentAt" timestamptz(3),
  "sentBy" uuid,
  CHECK (("sentAt" IS NULL AND "plan" IS NULL AND "sentBy" IS NULL) OR
         ("sentAt" IS NOT NULL AND "plan" IS NOT NULL AND "sentBy" IS NOT NULL))
);
CREATE UNIQUE INDEX "one_pending_diet" ON "DietConsultation" ("memberId") WHERE "sentAt" IS NULL;
CREATE INDEX "DietConsultation_memberId_sentAt_idx" ON "DietConsultation" ("memberId","sentAt");
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='zenith_app_runtime') THEN
 GRANT SELECT,INSERT,UPDATE ON "DietConsultation" TO zenith_app_runtime;
 END IF;
END $$;
COMMIT;
