BEGIN;
CREATE TABLE "PtFood" (
  "name" TEXT PRIMARY KEY,
  "kcal" DOUBLE PRECISION NOT NULL,
  "serving" DOUBLE PRECISION NOT NULL,
  "liquid" BOOLEAN NOT NULL DEFAULT false,
  "aliases" TEXT[],
  "source" TEXT NOT NULL
);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='zenith_app_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "PtFood" TO zenith_app_runtime;
  END IF;
END $$;
COMMIT;
