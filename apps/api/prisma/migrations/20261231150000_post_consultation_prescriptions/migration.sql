-- CreateEnum
CREATE TYPE "PrescriptionStatus" AS ENUM ('draft', 'published');

-- CreateTable
CREATE TABLE "consultation_notes" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "summary" TEXT NOT NULL,
    "diagnosis" TEXT,
    "follow_up_advice" TEXT,
    "follow_up_days" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "consultation_notes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "consultation_notes_follow_up_days_check" CHECK ("follow_up_days" IS NULL OR ("follow_up_days" >= 1 AND "follow_up_days" <= 365))
);

-- CreateTable
CREATE TABLE "prescriptions" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "status" "PrescriptionStatus" NOT NULL DEFAULT 'draft',
    "items" JSONB NOT NULL,
    "notes" TEXT,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "prescriptions_publish_timestamp_check" CHECK ("status" = 'draft' OR "published_at" IS NOT NULL)
);

-- CreateTable
CREATE TABLE "appointment_feedback" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_feedback_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "appointment_feedback_rating_check" CHECK ("rating" >= 1 AND "rating" <= 5)
);

-- CreateTable
CREATE TABLE "history_otps" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "used_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "history_otps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "consultation_notes_appointment_id_key" ON "consultation_notes"("appointment_id");
CREATE UNIQUE INDEX "consultation_notes_appointment_id_clinic_id_key" ON "consultation_notes"("appointment_id", "clinic_id");
CREATE INDEX "consultation_notes_clinic_id_doctor_id_idx" ON "consultation_notes"("clinic_id", "doctor_id");

CREATE UNIQUE INDEX "prescriptions_appointment_id_key" ON "prescriptions"("appointment_id");
CREATE UNIQUE INDEX "prescriptions_appointment_id_clinic_id_key" ON "prescriptions"("appointment_id", "clinic_id");
CREATE INDEX "prescriptions_clinic_id_status_idx" ON "prescriptions"("clinic_id", "status");

CREATE UNIQUE INDEX "appointment_feedback_appointment_id_key" ON "appointment_feedback"("appointment_id");
CREATE UNIQUE INDEX "appointment_feedback_appointment_id_clinic_id_key" ON "appointment_feedback"("appointment_id", "clinic_id");
CREATE INDEX "appointment_feedback_clinic_id_rating_idx" ON "appointment_feedback"("clinic_id", "rating");

CREATE INDEX "history_otps_clinic_id_email_expires_at_idx" ON "history_otps"("clinic_id", "email", "expires_at");
CREATE INDEX "history_otps_expires_at_idx" ON "history_otps"("expires_at");

-- AddForeignKey
ALTER TABLE "consultation_notes" ADD CONSTRAINT "consultation_notes_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "consultation_notes" ADD CONSTRAINT "consultation_notes_doctor_id_clinic_id_fkey" FOREIGN KEY ("doctor_id", "clinic_id") REFERENCES "doctors"("id", "clinic_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "consultation_notes" ADD CONSTRAINT "consultation_notes_appointment_id_clinic_id_fkey" FOREIGN KEY ("appointment_id", "clinic_id") REFERENCES "appointments"("id", "clinic_id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_doctor_id_clinic_id_fkey" FOREIGN KEY ("doctor_id", "clinic_id") REFERENCES "doctors"("id", "clinic_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_appointment_id_clinic_id_fkey" FOREIGN KEY ("appointment_id", "clinic_id") REFERENCES "appointments"("id", "clinic_id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "appointment_feedback" ADD CONSTRAINT "appointment_feedback_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "appointment_feedback" ADD CONSTRAINT "appointment_feedback_appointment_id_clinic_id_fkey" FOREIGN KEY ("appointment_id", "clinic_id") REFERENCES "appointments"("id", "clinic_id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "history_otps" ADD CONSTRAINT "history_otps_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
