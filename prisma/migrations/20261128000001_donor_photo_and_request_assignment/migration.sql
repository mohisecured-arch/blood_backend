-- AlterTable
ALTER TABLE "app_users" ADD COLUMN "photo_url" TEXT;

-- AlterTable
ALTER TABLE "donors" ADD COLUMN "photo_url" TEXT;

-- AlterTable
ALTER TABLE "blood_requests" ADD COLUMN "assigned_donor_id" UUID;

-- CreateIndex
CREATE INDEX "blood_requests_assigned_donor_id_idx" ON "blood_requests"("assigned_donor_id");

-- AddForeignKey
ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_assigned_donor_id_fkey" FOREIGN KEY ("assigned_donor_id") REFERENCES "donors"("id") ON DELETE SET NULL ON UPDATE CASCADE;
