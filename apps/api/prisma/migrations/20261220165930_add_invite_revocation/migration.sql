-- AlterTable
ALTER TABLE "invites" ADD COLUMN     "revoked_at" TIMESTAMPTZ(3);

-- Only one unaccepted, non-revoked invitation per clinic, email, and role.
CREATE UNIQUE INDEX "invites_one_active_per_clinic_email_role"
ON "invites" ("clinic_id", "email", "role")
WHERE "accepted_at" IS NULL
  AND "revoked_at" IS NULL;