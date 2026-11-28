-- CreateEnum
CREATE TYPE "BloodRequestTrackingStage" AS ENUM (
  'SUBMITTED',
  'ADMIN_APPROVED',
  'DONOR_ASSIGNED',
  'DONOR_NOTIFIED',
  'DONOR_ACCEPTED',
  'DONOR_ON_THE_WAY',
  'BLOOD_RECEIVED',
  'DONOR_DECLINED',
  'CANCELLED',
  'REJECTED'
);

-- AlterTable donors: schedule availability fields
ALTER TABLE "donors"
  ADD COLUMN "availability_mode" VARCHAR(20) NOT NULL DEFAULT 'ALWAYS',
  ADD COLUMN "available_weekdays" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "available_dates" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "available_from_date" DATE,
  ADD COLUMN "available_to_date" DATE,
  ADD COLUMN "availability_note" VARCHAR(300);

-- AlterTable blood_requests: tracking stages & timestamps
ALTER TABLE "blood_requests"
  ADD COLUMN "tracking_stage" "BloodRequestTrackingStage" NOT NULL DEFAULT 'SUBMITTED',
  ADD COLUMN "donor_assigned_at" TIMESTAMPTZ(6),
  ADD COLUMN "donor_notified_at" TIMESTAMPTZ(6),
  ADD COLUMN "donor_accepted_at" TIMESTAMPTZ(6),
  ADD COLUMN "donor_on_the_way_at" TIMESTAMPTZ(6),
  ADD COLUMN "blood_received_at" TIMESTAMPTZ(6),
  ADD COLUMN "donor_response_note" VARCHAR(500);

-- Backfill tracking_stage for existing rows
UPDATE "blood_requests"
SET "tracking_stage" = CASE
  WHEN "status" = 'FULFILLED' THEN 'BLOOD_RECEIVED'::"BloodRequestTrackingStage"
  WHEN "status" = 'REJECTED' THEN 'REJECTED'::"BloodRequestTrackingStage"
  WHEN "status" = 'CANCELLED' THEN 'CANCELLED'::"BloodRequestTrackingStage"
  WHEN "assigned_donor_id" IS NOT NULL AND "status" = 'DONOR_CONTACTED' THEN 'DONOR_ACCEPTED'::"BloodRequestTrackingStage"
  WHEN "assigned_donor_id" IS NOT NULL THEN 'DONOR_NOTIFIED'::"BloodRequestTrackingStage"
  WHEN "status" IN ('VERIFIED', 'PUBLISHED') THEN 'ADMIN_APPROVED'::"BloodRequestTrackingStage"
  ELSE 'SUBMITTED'::"BloodRequestTrackingStage"
END;

-- AlterTable blood_request_status_history: stage transitions
ALTER TABLE "blood_request_status_history"
  ADD COLUMN "previous_stage" "BloodRequestTrackingStage",
  ADD COLUMN "new_stage" "BloodRequestTrackingStage";
