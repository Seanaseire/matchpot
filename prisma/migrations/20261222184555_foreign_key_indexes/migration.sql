-- CreateIndex
CREATE INDEX "Account_userId_idx" ON "Account"("userId");

-- CreateIndex
CREATE INDEX "PaintReport_reporterId_idx" ON "PaintReport"("reporterId");

-- CreateIndex
CREATE INDEX "PaintSubmission_reviewedById_idx" ON "PaintSubmission"("reviewedById");

-- CreateIndex
CREATE INDEX "Report_projectId_status_idx" ON "Report"("projectId", "status");

-- CreateIndex
CREATE INDEX "Report_reporterId_idx" ON "Report"("reporterId");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
