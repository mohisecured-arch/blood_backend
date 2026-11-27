-- CreateEnum
CREATE TYPE "RoleName" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'DONOR');

-- CreateEnum
CREATE TYPE "LocationType" AS ENUM ('DIVISION', 'DISTRICT', 'UPAZILA', 'UNION', 'LOCAL_AREA');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "DonorApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "DonorAvailabilityStatus" AS ENUM ('AVAILABLE', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "BloodRequestStatus" AS ENUM ('PENDING', 'VERIFIED', 'PUBLISHED', 'DONOR_CONTACTED', 'FULFILLED', 'CANCELLED', 'EXPIRED', 'REJECTED');

-- CreateEnum
CREATE TYPE "UrgencyLevel" AS ENUM ('CRITICAL', 'URGENT', 'STANDARD');

-- CreateEnum
CREATE TYPE "OtpPurpose" AS ENUM ('DONOR_LOGIN', 'ACCOUNT_RECOVERY', 'PHONE_VERIFICATION');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('SMS', 'WHATSAPP', 'EMAIL', 'IN_APP');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED', 'READ');

-- CreateEnum
CREATE TYPE "CampaignStatus" AS ENUM ('UPCOMING', 'ONGOING', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "locations" (
    "id" UUID NOT NULL,
    "parent_id" UUID,
    "type" "LocationType" NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "name_en" VARCHAR(150) NOT NULL,
    "name_bn" VARCHAR(150) NOT NULL,
    "is_default_search" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blood_groups" (
    "id" UUID NOT NULL,
    "code" VARCHAR(10) NOT NULL,
    "name_en" VARCHAR(50) NOT NULL,
    "name_bn" VARCHAR(50) NOT NULL,
    "rh_factor" VARCHAR(10) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "blood_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_users" (
    "id" UUID NOT NULL,
    "phone_e164" VARCHAR(20),
    "email" VARCHAR(255),
    "password_hash" VARCHAR(255),
    "display_name" VARCHAR(150) NOT NULL,
    "preferred_locale" VARCHAR(5) NOT NULL DEFAULT 'bn',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_locked" BOOLEAN NOT NULL DEFAULT false,
    "locked_until" TIMESTAMPTZ(6),
    "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "app_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "name" "RoleName" NOT NULL,
    "description" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "assigned_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "family_id" UUID NOT NULL,
    "user_agent" VARCHAR(512),
    "ip_address" VARCHAR(64),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "replaced_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_challenges" (
    "id" UUID NOT NULL,
    "phone_e164" VARCHAR(20) NOT NULL,
    "purpose" "OtpPurpose" NOT NULL,
    "code_hash" VARCHAR(255) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "request_ip" VARCHAR(64),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "otp_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donors" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "phone_e164" VARCHAR(20) NOT NULL,
    "whatsapp_e164" VARCHAR(20),
    "blood_group_id" UUID NOT NULL,
    "date_of_birth" DATE NOT NULL,
    "gender" "Gender",
    "division_id" UUID NOT NULL,
    "district_id" UUID NOT NULL,
    "upazila_id" UUID NOT NULL,
    "union_id" UUID,
    "local_area" VARCHAR(150),
    "address_line" VARCHAR(300) NOT NULL,
    "last_donation_date" DATE,
    "approval_status" "DonorApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "availability_status" "DonorAvailabilityStatus" NOT NULL DEFAULT 'AVAILABLE',
    "total_donations_count" INTEGER NOT NULL DEFAULT 0,
    "reviewed_by_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "rejection_reason" VARCHAR(500),
    "pending_correction_note" VARCHAR(500),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "donors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donor_consents" (
    "id" UUID NOT NULL,
    "donor_id" UUID NOT NULL,
    "share_phone_publicly" BOOLEAN NOT NULL DEFAULT false,
    "share_whatsapp_publicly" BOOLEAN NOT NULL DEFAULT false,
    "allow_emergency_notifications" BOOLEAN NOT NULL DEFAULT true,
    "accepted_terms" BOOLEAN NOT NULL DEFAULT true,
    "consent_version" VARCHAR(20) NOT NULL DEFAULT '1.0',
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawn_at" TIMESTAMPTZ(6),
    "ip_address" VARCHAR(64),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "donor_consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donor_status_history" (
    "id" UUID NOT NULL,
    "donor_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "previous_approval_status" "DonorApprovalStatus",
    "new_approval_status" "DonorApprovalStatus",
    "previous_availability_status" "DonorAvailabilityStatus",
    "new_availability_status" "DonorAvailabilityStatus",
    "reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "donor_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blood_requests" (
    "id" UUID NOT NULL,
    "request_number" VARCHAR(32) NOT NULL,
    "patient_name" VARCHAR(150) NOT NULL,
    "contact_person_name" VARCHAR(150) NOT NULL,
    "contact_phone_e164" VARCHAR(20) NOT NULL,
    "contact_whatsapp_e164" VARCHAR(20),
    "blood_group_id" UUID NOT NULL,
    "units_needed" INTEGER NOT NULL DEFAULT 1,
    "hospital_name" VARCHAR(200) NOT NULL,
    "division_id" UUID NOT NULL,
    "district_id" UUID NOT NULL,
    "upazila_id" UUID NOT NULL,
    "union_id" UUID,
    "address_details" VARCHAR(300),
    "required_at" TIMESTAMPTZ(6) NOT NULL,
    "urgency_level" "UrgencyLevel" NOT NULL DEFAULT 'URGENT',
    "description" VARCHAR(1000),
    "publication_consent" BOOLEAN NOT NULL DEFAULT false,
    "contact_sharing_consent" BOOLEAN NOT NULL DEFAULT false,
    "status" "BloodRequestStatus" NOT NULL DEFAULT 'PENDING',
    "verified_by_id" UUID,
    "verified_at" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6),
    "fulfilled_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "rejection_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "blood_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blood_request_status_history" (
    "id" UUID NOT NULL,
    "blood_request_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "previous_status" "BloodRequestStatus",
    "new_status" "BloodRequestStatus" NOT NULL,
    "reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blood_request_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donations" (
    "id" UUID NOT NULL,
    "donor_id" UUID NOT NULL,
    "blood_request_id" UUID,
    "blood_group_id" UUID NOT NULL,
    "location_upazila_id" UUID,
    "hospital_name" VARCHAR(200),
    "donation_date" TIMESTAMPTZ(6) NOT NULL,
    "units" INTEGER NOT NULL DEFAULT 1,
    "notes" VARCHAR(500),
    "recorded_by_id" UUID,
    "verified" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "donations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campaigns" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "title_bn" VARCHAR(200) NOT NULL,
    "title_en" VARCHAR(200) NOT NULL,
    "summary_bn" VARCHAR(400) NOT NULL,
    "summary_en" VARCHAR(400) NOT NULL,
    "description_bn" TEXT NOT NULL,
    "description_en" TEXT NOT NULL,
    "location_text_bn" VARCHAR(250) NOT NULL,
    "location_text_en" VARCHAR(250) NOT NULL,
    "upazila_id" UUID,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "status" "CampaignStatus" NOT NULL DEFAULT 'UPCOMING',
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "image_url" VARCHAR(500),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faqs" (
    "id" UUID NOT NULL,
    "question_bn" VARCHAR(300) NOT NULL,
    "question_en" VARCHAR(300) NOT NULL,
    "answer_bn" TEXT NOT NULL,
    "answer_en" TEXT NOT NULL,
    "category" VARCHAR(60) NOT NULL DEFAULT 'general',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "faqs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "website_contents" (
    "id" UUID NOT NULL,
    "key" VARCHAR(80) NOT NULL,
    "title_bn" VARCHAR(250) NOT NULL,
    "title_en" VARCHAR(250) NOT NULL,
    "body_bn" TEXT NOT NULL,
    "body_en" TEXT NOT NULL,
    "metadata_json" JSONB,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "website_contents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "recipient_user_id" UUID,
    "recipient_donor_id" UUID,
    "channel" "NotificationChannel" NOT NULL,
    "template_key" VARCHAR(100) NOT NULL,
    "locale" VARCHAR(5) NOT NULL DEFAULT 'bn',
    "title_bn" VARCHAR(200) NOT NULL,
    "title_en" VARCHAR(200) NOT NULL,
    "message_bn" TEXT NOT NULL,
    "message_en" TEXT NOT NULL,
    "payload_json" JSONB,
    "status" "NotificationStatus" NOT NULL DEFAULT 'QUEUED',
    "provider_message_id" VARCHAR(160),
    "error_message" VARCHAR(500),
    "sent_at" TIMESTAMPTZ(6),
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_user_id" UUID,
    "actor_role" VARCHAR(40),
    "action" VARCHAR(100) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" VARCHAR(80),
    "previous_data" JSONB,
    "new_data" JSONB,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(512),
    "correlation_id" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "id" UUID NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "value_json" JSONB NOT NULL,
    "description" VARCHAR(300),
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "locations_code_key" ON "locations"("code");
CREATE INDEX "locations_type_parent_id_is_active_idx" ON "locations"("type", "parent_id", "is_active");
CREATE INDEX "locations_slug_idx" ON "locations"("slug");
CREATE INDEX "locations_is_default_search_idx" ON "locations"("is_default_search");
CREATE UNIQUE INDEX "locations_parent_id_type_slug_key" ON "locations"("parent_id", "type", "slug");

CREATE UNIQUE INDEX "blood_groups_code_key" ON "blood_groups"("code");
CREATE INDEX "blood_groups_is_active_sort_order_idx" ON "blood_groups"("is_active", "sort_order");

CREATE UNIQUE INDEX "app_users_phone_e164_key" ON "app_users"("phone_e164");
CREATE UNIQUE INDEX "app_users_email_key" ON "app_users"("email");
CREATE INDEX "app_users_phone_e164_idx" ON "app_users"("phone_e164");
CREATE INDEX "app_users_email_idx" ON "app_users"("email");
CREATE INDEX "app_users_is_active_idx" ON "app_users"("is_active");

CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

CREATE INDEX "user_roles_role_id_idx" ON "user_roles"("role_id");
CREATE UNIQUE INDEX "user_roles_user_id_role_id_key" ON "user_roles"("user_id", "role_id");

CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");
CREATE INDEX "refresh_tokens_user_id_revoked_at_idx" ON "refresh_tokens"("user_id", "revoked_at");
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

CREATE INDEX "otp_challenges_phone_e164_purpose_created_at_idx" ON "otp_challenges"("phone_e164", "purpose", "created_at");
CREATE INDEX "otp_challenges_expires_at_idx" ON "otp_challenges"("expires_at");

CREATE UNIQUE INDEX "donors_user_id_key" ON "donors"("user_id");
CREATE UNIQUE INDEX "donors_phone_e164_key" ON "donors"("phone_e164");
CREATE INDEX "donors_approval_status_availability_status_blood_group_id_d_idx" ON "donors"("approval_status", "availability_status", "blood_group_id", "district_id", "upazila_id");
CREATE INDEX "donors_approval_status_is_deleted_created_at_idx" ON "donors"("approval_status", "is_deleted", "created_at");
CREATE INDEX "donors_division_id_district_id_upazila_id_idx" ON "donors"("division_id", "district_id", "upazila_id");
CREATE INDEX "donors_blood_group_id_idx" ON "donors"("blood_group_id");
CREATE INDEX "donors_phone_e164_idx" ON "donors"("phone_e164");

CREATE INDEX "donor_consents_donor_id_is_current_idx" ON "donor_consents"("donor_id", "is_current");

CREATE INDEX "donor_status_history_donor_id_created_at_idx" ON "donor_status_history"("donor_id", "created_at");

CREATE UNIQUE INDEX "blood_requests_request_number_key" ON "blood_requests"("request_number");
CREATE INDEX "blood_requests_status_expires_at_urgency_level_required_at_idx" ON "blood_requests"("status", "expires_at", "urgency_level", "required_at");
CREATE INDEX "blood_requests_blood_group_id_district_id_upazila_id_idx" ON "blood_requests"("blood_group_id", "district_id", "upazila_id");
CREATE INDEX "blood_requests_request_number_idx" ON "blood_requests"("request_number");
CREATE INDEX "blood_requests_created_at_idx" ON "blood_requests"("created_at");

CREATE INDEX "blood_request_status_history_blood_request_id_created_at_idx" ON "blood_request_status_history"("blood_request_id", "created_at");

CREATE INDEX "donations_donor_id_donation_date_idx" ON "donations"("donor_id", "donation_date");
CREATE INDEX "donations_blood_request_id_idx" ON "donations"("blood_request_id");
CREATE INDEX "donations_donation_date_idx" ON "donations"("donation_date");

CREATE UNIQUE INDEX "campaigns_slug_key" ON "campaigns"("slug");
CREATE INDEX "campaigns_is_published_status_starts_at_idx" ON "campaigns"("is_published", "status", "starts_at");

CREATE INDEX "faqs_is_published_sort_order_idx" ON "faqs"("is_published", "sort_order");

CREATE UNIQUE INDEX "website_contents_key_key" ON "website_contents"("key");
CREATE INDEX "website_contents_key_is_published_idx" ON "website_contents"("key", "is_published");

CREATE INDEX "notifications_recipient_user_id_created_at_idx" ON "notifications"("recipient_user_id", "created_at");
CREATE INDEX "notifications_recipient_donor_id_status_created_at_idx" ON "notifications"("recipient_donor_id", "status", "created_at");

CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");
CREATE INDEX "audit_logs_actor_user_id_created_at_idx" ON "audit_logs"("actor_user_id", "created_at");
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs"("action", "created_at");
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

CREATE UNIQUE INDEX "system_settings_key_key" ON "system_settings"("key");
CREATE INDEX "system_settings_is_public_idx" ON "system_settings"("is_public");

-- AddForeignKey
ALTER TABLE "locations" ADD CONSTRAINT "locations_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "donors" ADD CONSTRAINT "donors_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "donors" ADD CONSTRAINT "donors_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "donors" ADD CONSTRAINT "donors_blood_group_id_fkey" FOREIGN KEY ("blood_group_id") REFERENCES "blood_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "donors" ADD CONSTRAINT "donors_division_id_fkey" FOREIGN KEY ("division_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "donors" ADD CONSTRAINT "donors_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "donors" ADD CONSTRAINT "donors_upazila_id_fkey" FOREIGN KEY ("upazila_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "donors" ADD CONSTRAINT "donors_union_id_fkey" FOREIGN KEY ("union_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "donor_consents" ADD CONSTRAINT "donor_consents_donor_id_fkey" FOREIGN KEY ("donor_id") REFERENCES "donors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "donor_status_history" ADD CONSTRAINT "donor_status_history_donor_id_fkey" FOREIGN KEY ("donor_id") REFERENCES "donors"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "donor_status_history" ADD CONSTRAINT "donor_status_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_blood_group_id_fkey" FOREIGN KEY ("blood_group_id") REFERENCES "blood_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_division_id_fkey" FOREIGN KEY ("division_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_district_id_fkey" FOREIGN KEY ("district_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_upazila_id_fkey" FOREIGN KEY ("upazila_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_union_id_fkey" FOREIGN KEY ("union_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "blood_request_status_history" ADD CONSTRAINT "blood_request_status_history_blood_request_id_fkey" FOREIGN KEY ("blood_request_id") REFERENCES "blood_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "blood_request_status_history" ADD CONSTRAINT "blood_request_status_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "donations" ADD CONSTRAINT "donations_donor_id_fkey" FOREIGN KEY ("donor_id") REFERENCES "donors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "donations" ADD CONSTRAINT "donations_blood_request_id_fkey" FOREIGN KEY ("blood_request_id") REFERENCES "blood_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "donations" ADD CONSTRAINT "donations_blood_group_id_fkey" FOREIGN KEY ("blood_group_id") REFERENCES "blood_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "donations" ADD CONSTRAINT "donations_location_upazila_id_fkey" FOREIGN KEY ("location_upazila_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "donations" ADD CONSTRAINT "donations_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_upazila_id_fkey" FOREIGN KEY ("upazila_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "website_contents" ADD CONSTRAINT "website_contents_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "app_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_donor_id_fkey" FOREIGN KEY ("recipient_donor_id") REFERENCES "donors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "app_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Domain Integrity Constraints
ALTER TABLE "blood_requests" ADD CONSTRAINT "blood_requests_units_positive" CHECK ("units_needed" >= 1 AND "units_needed" <= 20);
ALTER TABLE "donations" ADD CONSTRAINT "donations_units_positive" CHECK ("units" >= 1 AND "units" <= 10);
ALTER TABLE "donors" ADD CONSTRAINT "donors_total_donations_non_negative" CHECK ("total_donations_count" >= 0);
