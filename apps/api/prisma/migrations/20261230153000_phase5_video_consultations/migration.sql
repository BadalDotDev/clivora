-- Phase 5: Video consultation rooms linked 1:1 with clinic appointments,
-- plus video_recovery purpose for passwordless patient access recovery.
-- Additive only; do not apply automatically to hosted databases.

-- AlterEnum
ALTER TYPE "EmailOtpPurpose" ADD VALUE 'video_recovery';

-- CreateEnum
CREATE TYPE "VideoConsultationStatus" AS ENUM ('scheduled', 'live', 'ended', 'cancelled');

-- CreateTable
CREATE TABLE "video_consultations" (
    "id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'agora',
    "channel_name" TEXT NOT NULL,
    "status" "VideoConsultationStatus" NOT NULL DEFAULT 'scheduled',
    "doctor_joined_at" TIMESTAMPTZ(3),
    "patient_joined_at" TIMESTAMPTZ(3),
    "ended_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "video_consultations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "video_consultations_appointment_id_key"
ON "video_consultations"("appointment_id");

-- CreateIndex
CREATE UNIQUE INDEX "video_consultations_channel_name_key"
ON "video_consultations"("channel_name");

-- CreateIndex
CREATE UNIQUE INDEX "video_consultations_id_clinic_id_key"
ON "video_consultations"("id", "clinic_id");

-- CreateIndex
CREATE UNIQUE INDEX "video_consultations_appointment_id_clinic_id_key"
ON "video_consultations"("appointment_id", "clinic_id");

-- CreateIndex
CREATE INDEX "video_consultations_clinic_id_status_idx"
ON "video_consultations"("clinic_id", "status");

-- AddForeignKey
ALTER TABLE "video_consultations"
ADD CONSTRAINT "video_consultations_clinic_id_fkey"
FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey (composite tenant-scoped relation matching existing schema)
ALTER TABLE "video_consultations"
ADD CONSTRAINT "video_consultations_appointment_id_clinic_id_fkey"
FOREIGN KEY ("appointment_id", "clinic_id") REFERENCES "appointments"("id", "clinic_id")
ON DELETE RESTRICT ON UPDATE CASCADE;
