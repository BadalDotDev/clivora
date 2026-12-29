-- Phase 4 Batch 1: Guest booking hold ownership, scoped email OTPs,
-- payment idempotency fields, and webhook event persistence.
-- Additive only; assumes email_otps and payments are empty (unused in Phases 0-3).

-- CreateEnum
CREATE TYPE "EmailOtpPurpose" AS ENUM ('booking_verify');

-- AlterTable: appointments
ALTER TABLE "appointments"
ADD COLUMN "hold_token_hash" TEXT,
ADD COLUMN "otp_verified_at" TIMESTAMPTZ(3),
ADD COLUMN "otp_verified_email" TEXT;

-- Supports composite tenant-scoped FKs from email_otps and payments.
CREATE UNIQUE INDEX "appointments_id_clinic_id_key"
ON "appointments"("id", "clinic_id");

CREATE UNIQUE INDEX "appointments_hold_token_hash_key"
ON "appointments"("hold_token_hash");

-- Prisma schema syntax cannot express multi-column CHECK constraints.
ALTER TABLE "appointments"
ADD CONSTRAINT "appointments_otp_verification_pair"
CHECK (("otp_verified_at" IS NULL) = ("otp_verified_email" IS NULL));

-- AlterTable: email_otps
ALTER TABLE "email_otps"
ADD COLUMN "clinic_id" UUID NOT NULL,
ADD COLUMN "appointment_id" UUID NOT NULL,
ADD COLUMN "purpose" "EmailOtpPurpose" NOT NULL DEFAULT 'booking_verify',
ADD COLUMN "revoked_at" TIMESTAMPTZ(3);

CREATE INDEX "email_otps_clinic_id_appointment_id_idx"
ON "email_otps"("clinic_id", "appointment_id");

CREATE INDEX "email_otps_expires_at_idx"
ON "email_otps"("expires_at");

ALTER TABLE "email_otps"
ADD CONSTRAINT "email_otps_clinic_id_fkey"
FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "email_otps"
ADD CONSTRAINT "email_otps_appointment_id_clinic_id_fkey"
FOREIGN KEY ("appointment_id", "clinic_id") REFERENCES "appointments"("id", "clinic_id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "email_otps"
ADD CONSTRAINT "email_otps_nonnegative_attempts"
CHECK ("attempts" >= 0);

-- Only one unused, unrevoked OTP per hold and purpose.
-- Prisma schema syntax cannot express partial unique indexes with a WHERE clause.
CREATE UNIQUE INDEX "email_otps_one_active_per_appointment_purpose"
ON "email_otps"("clinic_id", "appointment_id", "purpose")
WHERE "used_at" IS NULL
  AND "revoked_at" IS NULL;

-- AlterTable: payments (replaces legacy single-column FK with composite tenant FK)
ALTER TABLE "payments"
ADD COLUMN "clinic_id" UUID NOT NULL,
ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'INR',
ADD COLUMN "paid_at" TIMESTAMPTZ(3),
ADD COLUMN "failed_at" TIMESTAMPTZ(3),
ADD COLUMN "failure_reason" TEXT;

CREATE UNIQUE INDEX "payments_provider_provider_order_id_key"
ON "payments"("provider", "provider_order_id");

CREATE UNIQUE INDEX "payments_provider_provider_payment_id_key"
ON "payments"("provider", "provider_payment_id");

CREATE INDEX "payments_clinic_id_status_idx"
ON "payments"("clinic_id", "status");

ALTER TABLE "payments"
ADD CONSTRAINT "payments_clinic_id_fkey"
FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payments"
ADD CONSTRAINT "payments_appointment_id_clinic_id_fkey"
FOREIGN KEY ("appointment_id", "clinic_id") REFERENCES "appointments"("id", "clinic_id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- Redundant once the composite (appointment_id, clinic_id) FK above is enforced.
ALTER TABLE "payments"
DROP CONSTRAINT "payments_appointment_id_fkey";

-- The initial migration already creates payments_valid_amounts; replace it with the stricter INR-aware definition.
ALTER TABLE "payments"
DROP CONSTRAINT IF EXISTS "payments_valid_amounts";

ALTER TABLE "payments"
ADD CONSTRAINT "payments_valid_amounts"
CHECK (
    "amount_paise" >= 0
    AND "refunded_paise" >= 0
    AND "refunded_paise" <= "amount_paise"
    AND "currency" = 'INR'
);

-- CreateTable: payment_webhook_events
CREATE TABLE "payment_webhook_events" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),

    CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_webhook_events_provider_event_id_key"
ON "payment_webhook_events"("provider", "event_id");

CREATE INDEX "payment_webhook_events_provider_event_type_idx"
ON "payment_webhook_events"("provider", "event_type");

CREATE INDEX "payment_webhook_events_received_at_idx"
ON "payment_webhook_events"("received_at");
