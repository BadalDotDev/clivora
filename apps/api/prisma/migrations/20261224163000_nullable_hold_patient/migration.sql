-- Allow temporary booking holds without a patient record yet.
ALTER TABLE "appointments"
ALTER COLUMN "patient_id" DROP NOT NULL;

-- Enforce hold and confirmation lifecycle invariants:
-- - held appointments must have hold_expires_at (patient_id may be NULL)
-- - confirmed appointments must have a patient_id and hold_expires_at IS NULL
-- - other statuses (cancelled, completed, no_show, expired) remain valid
ALTER TABLE "appointments"
ADD CONSTRAINT "appointments_hold_and_patient_lifecycle"
CHECK (
    (
        "status" = 'held'
        AND "hold_expires_at" IS NOT NULL
    )
    OR (
        "status" = 'confirmed'
        AND "patient_id" IS NOT NULL
        AND "hold_expires_at" IS NULL
    )
    OR (
        "status" NOT IN ('held', 'confirmed')
    )
);

-- Keep lazy hold expiration queries efficient without background workers.
CREATE INDEX "appointments_expired_holds_idx"
ON "appointments" ("clinic_id", "doctor_id", "hold_expires_at")
WHERE "status" = 'held';
