-- Phase 4 Batch 6.1.1: Management token expiry on appointments.
-- Additive only; safe to run through Prisma Migrate.

ALTER TABLE "appointments"
ADD COLUMN "manage_token_expires_at" TIMESTAMPTZ(3);

-- Backfill existing appointments that already have a management token.
-- Rows without a management token remain NULL.
UPDATE "appointments"
SET "manage_token_expires_at" = "ends_at" + INTERVAL '720 hours'
WHERE "manage_token_hash" IS NOT NULL
  AND "manage_token_expires_at" IS NULL;
