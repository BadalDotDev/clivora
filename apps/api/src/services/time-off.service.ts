import type {
  AffectedAppointmentPreview,
  CreateClinicClosureInput,
  CreateDoctorTimeOffInput,
  TimeOffResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import type { EmailMessage } from './email.service';
import {
  cancelAffectedAppointments,
  findAffectedAppointments,
  lockAndValidateTimeOffScope,
  toAffectedPreviews,
} from './time-off-cancel';
import {
  deleteClinicClosureRecord,
  deleteDoctorTimeOffRecord,
  getClinicTimezoneById,
  listClinicClosureRecords,
  listDoctorTimeOffRecords,
  TimeOffNotFoundError,
} from './time-off-records';
import {
  defaultRefundBoundary,
  getTimeOffUtcRange,
  parseLocalDateToPrismaDate,
  sendTimeOffCancellationEmails,
  serializeTimeOff,
  TIME_OFF_SELECT,
  type RefundBoundary,
} from './time-off.helpers';

export { TimeOffNotFoundError };

export class AffectedAppointmentsConfirmationRequiredError extends Error {
  constructor(public readonly affectedAppointments: AffectedAppointmentPreview[]) {
    super('Existing appointments will be cancelled. Explicit confirmation is required.');
    this.name = 'AffectedAppointmentsConfirmationRequiredError';
  }
}

type TimeOffServiceDependencies = {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  refundBoundary?: RefundBoundary;
  now?: () => Date;
};

type CreateScopedTimeOffParams = {
  clinicId: string;
  actorUserId: string;
  doctorId: string | null;
  input: CreateDoctorTimeOffInput | CreateClinicClosureInput;
};

export function createTimeOffService({
  prisma,
  emailService,
  refundBoundary = defaultRefundBoundary,
  now = () => new Date(),
}: TimeOffServiceDependencies) {
  async function createScopedTimeOff({
    clinicId,
    actorUserId,
    doctorId,
    input,
  }: CreateScopedTimeOffParams): Promise<{
    timeOff: TimeOffResponse;
    cancelledAppointmentCount: number;
  }> {
    const branchId = input.branchId ?? null;
    const reason = input.reason ?? null;
    const cancelReason = reason ?? 'Cancelled due to doctor leave or clinic closure.';
    const currentTime = now();

    const { timeOff, cancelledAppointmentCount, emailTargets } = await prisma.$transaction(
      async (tx) => {
        const { timezone } = await lockAndValidateTimeOffScope({
          tx,
          clinicId,
          doctorId,
          branchId,
        });

        const { rangeStartUtc, rangeEndUtc } = getTimeOffUtcRange(
          input.startsOn,
          input.endsOn,
          timezone,
        );

        const affected = await findAffectedAppointments({
          tx,
          clinicId,
          doctorId,
          branchId,
          rangeStartUtc,
          rangeEndUtc,
          currentTime,
        });

        if (affected.length > 0 && !input.confirmCancelAffected) {
          throw new AffectedAppointmentsConfirmationRequiredError(toAffectedPreviews(affected));
        }

        const created = await tx.timeOff.create({
          data: {
            clinicId,
            doctorId,
            branchId,
            startsOn: parseLocalDateToPrismaDate(input.startsOn),
            endsOn: parseLocalDateToPrismaDate(input.endsOn),
            reason,
          },
          select: TIME_OFF_SELECT,
        });

        const targets = await cancelAffectedAppointments({
          tx,
          refundBoundary,
          affected,
          clinicId,
          actorUserId,
          timeOffId: created.id,
          reason,
          cancelReason,
        });

        await tx.auditLog.create({
          data: {
            clinicId,
            actorUserId,
            action: doctorId ? 'time_off.created' : 'closure.created',
            entity: 'time_off',
            entityId: created.id,
            details: {
              doctorId,
              branchId,
              startsOn: input.startsOn,
              endsOn: input.endsOn,
              cancelledAppointmentCount: affected.length,
            },
          },
        });

        return {
          timeOff: serializeTimeOff(created),
          cancelledAppointmentCount: affected.length,
          emailTargets: targets,
        };
      },
    );

    // Notify affected patients only after transaction commit succeeds.
    await sendTimeOffCancellationEmails(emailService, emailTargets);
    return { timeOff, cancelledAppointmentCount };
  }

  return {
    getClinicTimezone: (clinicId: string) => getClinicTimezoneById(prisma, clinicId),
    listDoctorTimeOff: (clinicId: string, doctorId: string) =>
      listDoctorTimeOffRecords(prisma, clinicId, doctorId),
    listClinicClosures: (clinicId: string) => listClinicClosureRecords(prisma, clinicId),
    createDoctorTimeOff: (
      clinicId: string,
      doctorId: string,
      actorUserId: string,
      input: CreateDoctorTimeOffInput,
    ) => createScopedTimeOff({ clinicId, actorUserId, doctorId, input }),
    createClinicClosure: (clinicId: string, actorUserId: string, input: CreateClinicClosureInput) =>
      createScopedTimeOff({ clinicId, actorUserId, doctorId: null, input }),
    deleteDoctorTimeOff: (
      clinicId: string,
      doctorId: string,
      timeOffId: string,
      actorUserId: string,
    ) => deleteDoctorTimeOffRecord(prisma, clinicId, doctorId, timeOffId, actorUserId),
    deleteClinicClosure: (clinicId: string, closureId: string, actorUserId: string) =>
      deleteClinicClosureRecord(prisma, clinicId, closureId, actorUserId),
  };
}
