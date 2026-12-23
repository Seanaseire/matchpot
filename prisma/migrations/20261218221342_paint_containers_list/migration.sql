-- A paint can come in more than one format, so the single value becomes a list.
ALTER TABLE "Paint" ADD COLUMN "containers" TEXT[] DEFAULT ARRAY[]::TEXT[];
UPDATE "Paint" SET "containers" = ARRAY["container"] WHERE "container" IS NOT NULL;
ALTER TABLE "Paint" DROP COLUMN "container";