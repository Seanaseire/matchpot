BEGIN;

-- Distributed fixed-window counters used by the application-level abuse controls.
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "resetAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "RateLimit_resetAt_idx" ON "RateLimit"("resetAt");

-- Block old application instances from inserting a report between the duplicate check and the
-- unique-index creation. No report row is changed or discarded by this migration.
LOCK TABLE "Report", "PaintReport" IN SHARE ROW EXCLUSIVE MODE;

-- Stop rather than discard or silently resolve moderation data if an earlier race already made
-- duplicate open reports. Check and resolve those rows deliberately before retrying the migration.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Report"
    WHERE "status" = 'OPEN' AND "reporterId" IS NOT NULL
    GROUP BY "projectId", "reporterId"
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate open project reports exist; resolve them before applying this migration.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "PaintReport"
    WHERE "status" = 'OPEN' AND "reporterId" IS NOT NULL
    GROUP BY "paintId", "reporterId"
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate open paint reports exist; resolve them before applying this migration.';
  END IF;
END $$;

CREATE UNIQUE INDEX "Report_one_open_per_reporter_project"
ON "Report"("projectId", "reporterId")
WHERE "status" = 'OPEN' AND "reporterId" IS NOT NULL;

CREATE UNIQUE INDEX "PaintReport_one_open_per_reporter_paint"
ON "PaintReport"("paintId", "reporterId")
WHERE "status" = 'OPEN' AND "reporterId" IS NOT NULL;

COMMIT;
