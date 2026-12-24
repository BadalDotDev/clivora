-- Phase 4 Batch 3: Confirmation email delivery tracking (outbox fields on appointments).
-- Additive only; safe for existing rows via nullable/default values.

ALTER TABLE "appointments"
ADD COLUMN "confirmation_email_sent_at" TIMESTAMPTZ(3),
ADD COLUMN "confirmation_email_attempts" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "appointments"
ADD CONSTRAINT "appointments_nonnegative_email_attempts"
CHECK ("confirmation_email_attempts" >= 0);

-- Efficient lookup for confirmed appointments whose confirmation email still needs retry.
CREATE INDEX "appointments_pending_confirmation_emails_idx"
ON "appointments" ("clinic_id", "confirmation_email_attempts")
WHERE "status" = 'confirmed'
  AND "confirmation_email_sent_at" IS NULL;
