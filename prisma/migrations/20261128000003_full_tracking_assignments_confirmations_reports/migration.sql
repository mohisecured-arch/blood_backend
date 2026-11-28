-- CreateEnum
CREATE TYPE "DonorAssignmentStatus" AS ENUM (
  'ASSIGNED',
  'NOTIFIED',
  'ACCEPTED',
  'DECLINED',
  'UNAVAILABLE',
  'ON_THE_WAY',
  'REASSIGNED',
  'COMPLETED',
  'CANCELLED'
);

-- AlterEnum OtpPurpose
ALTER TYPE "OtpPurpose" ADD VALUE IF NOT EXISTS 'REQUEST_TRACKING';

-- Update BloodRequestTrackingStage enum cleanly with canonical + exceptional stages
ALTER TABLE "blood_requests" ALTER COLUMN "tracking_stage" DROP DEFAULT;
ALTER TABLE "blood_requests" ALTER COLUMN "tracking_stage" TYPE TEXT;
ALTER TABLE "blood_request_status_history" ALTER COLUMN "previous_stage" TYPE TEXT;
ALTER TABLE "blood_request_status_history" ALTER COLUMN "new_stage" TYPE TEXT;

UPDATE "blood_requests" SET "tracking_stage" = CASE
  WHEN "tracking_stage" = 'SUBMITTED' THEN 'APPLICATION_SUBMITTED'
  WHEN "tracking_stage" = 'ADMIN_APPROVED' THEN 'APPROVED_BY_ADMIN'
  WHEN "tracking_stage" = 'REJECTED' THEN 'APPLICATION_REJECTED'
  WHEN "tracking_stage" = 'CANCELLED' THEN 'APPLICATION_CANCELLED'
  WHEN "status" = 'EXPIRED' THEN 'APPLICATION_EXPIRED'
  ELSE "tracking_stage"
END;

UPDATE "blood_request_status_history" SET
  "previous_stage" = CASE
    WHEN "previous_stage" = 'SUBMITTED' THEN 'APPLICATION_SUBMITTED'
    WHEN "previous_stage" = 'ADMIN_APPROVED' THEN 'APPROVED_BY_ADMIN'
    WHEN "previous_stage" = 'REJECTED' THEN 'APPLICATION_REJECTED'
    WHEN "previous_stage" = 'CANCELLED' THEN 'APPLICATION_CANCELLED'
    ELSE "previous_stage"
  END,
  "new_stage" = CASE
    WHEN "new_stage" = 'SUBMITTED' THEN 'APPLICATION_SUBMITTED'
    WHEN "new_stage" = 'ADMIN_APPROVED' THEN 'APPROVED_BY_ADMIN'
    WHEN "new_stage" = 'REJECTED' THEN 'APPLICATION_REJECTED'
    WHEN "new_stage" = 'CANCELLED' THEN 'APPLICATION_CANCELLED'
    ELSE "new_stage"
  END;

DROP TYPE "BloodRequestTrackingStage";
CREATE TYPE "BloodRequestTrackingStage" AS ENUM (
  'APPLICATION_SUBMITTED',
  'APPROVED_BY_ADMIN',
  'DONOR_ASSIGNED',
  'DONOR_NOTIFIED',
  'DONOR_ACCEPTED',
  'DONOR_ON_THE_WAY',
  'BLOOD_RECEIVED',
  'APPLICATION_REJECTED',
  'DONOR_DECLINED',
  'DONOR_UNAVAILABLE',
  'DONOR_REASSIGNED',
  'APPLICATION_CANCELLED',
  'APPLICATION_EXPIRED'
);

ALTER TABLE "blood_requests"
  ALTER COLUMN "tracking_stage" TYPE "BloodRequestTrackingStage" USING ("tracking_stage"::"BloodRequestTrackingStage"),
  ALTER COLUMN "tracking_stage" SET DEFAULT 'APPLICATION_SUBMITTED';

ALTER TABLE "blood_request_status_history"
  ADD COLUMN "changed_by_type" VARCHAR(30) DEFAULT 'SYSTEM',
  ADD COLUMN "changed_by_label" VARCHAR(150),
  ALTER COLUMN "previous_stage" TYPE "BloodRequestTrackingStage" USING ("previous_stage"::"BloodRequestTrackingStage"),
  ALTER COLUMN "new_stage" TYPE "BloodRequestTrackingStage" USING ("new_stage"::"BloodRequestTrackingStage");

-- CreateTable blood_request_trackings
CREATE TABLE "blood_request_trackings" (
  "id" UUID NOT NULL,
  "blood_request_id" UUID NOT NULL,
  "tracking_number" VARCHAR(32) NOT NULL,
  "tracking_token_hash" VARCHAR(128) NOT NULL,
  "tracking_url" VARCHAR(500) NOT NULL,
  "current_stage" "BloodRequestTrackingStage" NOT NULL DEFAULT 'APPLICATION_SUBMITTED',
  "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approved_at" TIMESTAMPTZ(6),
  "donor_assigned_at" TIMESTAMPTZ(6),
  "donor_notified_at" TIMESTAMPTZ(6),
  "donor_accepted_at" TIMESTAMPTZ(6),
  "donor_on_the_way_at" TIMESTAMPTZ(6),
  "blood_received_at" TIMESTAMPTZ(6),
  "last_changed_by_type" VARCHAR(30),
  "last_changed_by_user_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "blood_request_trackings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "blood_request_trackings_blood_request_id_key" ON "blood_request_trackings"("blood_request_id");
CREATE UNIQUE INDEX "blood_request_trackings_tracking_number_key" ON "blood_request_trackings"("tracking_number");
CREATE UNIQUE INDEX "blood_request_trackings_tracking_token_hash_key" ON "blood_request_trackings"("tracking_token_hash");
CREATE INDEX "blood_request_trackings_tracking_number_idx" ON "blood_request_trackings"("tracking_number");
CREATE INDEX "blood_request_trackings_current_stage_updated_at_idx" ON "blood_request_trackings"("current_stage", "updated_at");

ALTER TABLE "blood_request_trackings"
  ADD CONSTRAINT "blood_request_trackings_blood_request_id_fkey" FOREIGN KEY ("blood_request_id") REFERENCES "blood_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "blood_request_trackings_last_changed_by_user_id_fkey" FOREIGN KEY ("last_changed_by_user_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable donor_assignments
CREATE TABLE "donor_assignments" (
  "id" UUID NOT NULL,
  "blood_request_id" UUID NOT NULL,
  "donor_id" UUID NOT NULL,
  "assigned_by_id" UUID,
  "status" "DonorAssignmentStatus" NOT NULL DEFAULT 'ASSIGNED',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notified_at" TIMESTAMPTZ(6),
  "responded_at" TIMESTAMPTZ(6),
  "on_the_way_at" TIMESTAMPTZ(6),
  "completed_at" TIMESTAMPTZ(6),
  "decline_reason" VARCHAR(500),
  "notes" VARCHAR(500),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "donor_assignments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "donor_assignments_blood_request_id_is_active_status_idx" ON "donor_assignments"("blood_request_id", "is_active", "status");
CREATE INDEX "donor_assignments_donor_id_status_created_at_idx" ON "donor_assignments"("donor_id", "status", "created_at");

ALTER TABLE "donor_assignments"
  ADD CONSTRAINT "donor_assignments_blood_request_id_fkey" FOREIGN KEY ("blood_request_id") REFERENCES "blood_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "donor_assignments_donor_id_fkey" FOREIGN KEY ("donor_id") REFERENCES "donors"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "donor_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable donor_assignment_status_history
CREATE TABLE "donor_assignment_status_history" (
  "id" UUID NOT NULL,
  "assignment_id" UUID NOT NULL,
  "actor_user_id" UUID,
  "changed_by_type" VARCHAR(30) NOT NULL DEFAULT 'SYSTEM',
  "previous_status" "DonorAssignmentStatus",
  "new_status" "DonorAssignmentStatus" NOT NULL,
  "reason" VARCHAR(500),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "donor_assignment_status_history_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "donor_assignment_status_history_assignment_id_created_at_idx" ON "donor_assignment_status_history"("assignment_id", "created_at");

ALTER TABLE "donor_assignment_status_history"
  ADD CONSTRAINT "donor_assignment_status_history_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "donor_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "donor_assignment_status_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable donations
ALTER TABLE "donations"
  ADD COLUMN "assignment_id" UUID,
  ADD COLUMN "recipient_consent_granted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "correction_reason" VARCHAR(500);

CREATE UNIQUE INDEX "donations_assignment_id_key" ON "donations"("assignment_id");
CREATE UNIQUE INDEX "donations_blood_request_id_donor_id_key" ON "donations"("blood_request_id", "donor_id");

ALTER TABLE "donations"
  ADD CONSTRAINT "donations_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "donor_assignments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable donation_confirmations
CREATE TABLE "donation_confirmations" (
  "id" UUID NOT NULL,
  "donation_id" UUID NOT NULL,
  "blood_request_id" UUID NOT NULL,
  "assignment_id" UUID,
  "confirmed_by_role" VARCHAR(30) NOT NULL,
  "confirmed_by_user_id" UUID,
  "confirmation_method" VARCHAR(40) NOT NULL,
  "recipient_consent_granted" BOOLEAN NOT NULL DEFAULT false,
  "notes" VARCHAR(500),
  "confirmed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "donation_confirmations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "donation_confirmations_donation_id_key" ON "donation_confirmations"("donation_id");
CREATE INDEX "donation_confirmations_blood_request_id_confirmed_at_idx" ON "donation_confirmations"("blood_request_id", "confirmed_at");

ALTER TABLE "donation_confirmations"
  ADD CONSTRAINT "donation_confirmations_donation_id_fkey" FOREIGN KEY ("donation_id") REFERENCES "donations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "donation_confirmations_blood_request_id_fkey" FOREIGN KEY ("blood_request_id") REFERENCES "blood_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "donation_confirmations_confirmed_by_user_id_fkey" FOREIGN KEY ("confirmed_by_user_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable notification_delivery_logs
CREATE TABLE "notification_delivery_logs" (
  "id" UUID NOT NULL,
  "notification_id" UUID NOT NULL,
  "attempt_number" INTEGER NOT NULL DEFAULT 1,
  "channel" "NotificationChannel" NOT NULL,
  "provider_name" VARCHAR(80) NOT NULL,
  "status" "NotificationStatus" NOT NULL,
  "provider_message_id" VARCHAR(160),
  "error_message" VARCHAR(500),
  "response_metadata_json" JSONB,
  "attempted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notification_delivery_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "notification_delivery_logs_notification_id_attempted_at_idx" ON "notification_delivery_logs"("notification_id", "attempted_at");
CREATE INDEX "notification_delivery_logs_status_attempted_at_idx" ON "notification_delivery_logs"("status", "attempted_at");

ALTER TABLE "notification_delivery_logs"
  ADD CONSTRAINT "notification_delivery_logs_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable report_export_jobs
CREATE TABLE "report_export_jobs" (
  "id" UUID NOT NULL,
  "report_type" VARCHAR(60) NOT NULL,
  "format" VARCHAR(20) NOT NULL,
  "filters_json" JSONB,
  "row_count" INTEGER NOT NULL DEFAULT 0,
  "requested_by_user_id" UUID,
  "status" VARCHAR(30) NOT NULL DEFAULT 'COMPLETED',
  "file_name" VARCHAR(200) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ(6),

  CONSTRAINT "report_export_jobs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "report_export_jobs_requested_by_user_id_created_at_idx" ON "report_export_jobs"("requested_by_user_id", "created_at");
CREATE INDEX "report_export_jobs_report_type_created_at_idx" ON "report_export_jobs"("report_type", "created_at");

ALTER TABLE "report_export_jobs"
  ADD CONSTRAINT "report_export_jobs_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
