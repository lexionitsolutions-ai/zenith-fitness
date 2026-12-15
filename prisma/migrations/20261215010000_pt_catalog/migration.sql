ALTER TABLE "PtFood" ADD COLUMN "catalog" JSONB;
CREATE UNIQUE INDEX "PtFood_normalized_name" ON "PtFood" (lower(regexp_replace(trim("name"), '\s+', ' ', 'g')));
