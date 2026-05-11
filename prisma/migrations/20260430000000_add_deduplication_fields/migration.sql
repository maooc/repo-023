-- AlterTable
ALTER TABLE "DeviceRule" ADD COLUMN "deduplicationWindowSeconds" INTEGER DEFAULT 300;

-- AlterTable
ALTER TABLE "DeviceAlert" ADD COLUMN "lastOccurredAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "DeviceAlert" ADD COLUMN "occurrenceCount" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "DeviceAlert_deviceId_ruleId_status_idx" ON "DeviceAlert"("deviceId", "ruleId", "status");
