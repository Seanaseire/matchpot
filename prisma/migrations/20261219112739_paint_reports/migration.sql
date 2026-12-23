-- CreateTable
CREATE TABLE "PaintReport" (
    "id" TEXT NOT NULL,
    "paintId" TEXT NOT NULL,
    "reporterId" TEXT,
    "issue" TEXT NOT NULL,
    "suggestedHex" CHAR(7),
    "note" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "PaintReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaintReport_status_createdAt_idx" ON "PaintReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PaintReport_paintId_idx" ON "PaintReport"("paintId");

-- AddForeignKey
ALTER TABLE "PaintReport" ADD CONSTRAINT "PaintReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
