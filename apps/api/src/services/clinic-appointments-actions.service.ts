import type {
  CancelClinicAppointmentInput,
  ClinicAppointmentActionResponse,
} from '@clivora/shared';
import type { PrismaClient } from '../../generated/prisma/client';
import { deliverClinicAdminCancellationEmails } from './clinic-appointments-emails';
import { runConfirmedAppointmentTransition } from './clinic-appointments-transition';
import type { EmailMessage } from './email.service';
import { defaultRefundBoundary, type RefundBoundary } from './time-off.helpers';

type ActionsServiceDependencies = {
  prisma: PrismaClient;
  emailService: { sendEmail(message: EmailMessage): Promise<void> };
  refundBoundary?: RefundBoundary;
  now?: () => Date;
};

export function createClinicAppointmentsActionsService({
  prisma,
  emailService,
  refundBoundary = defaultRefundBoundary,
  now = () => new Date(),
}: ActionsServiceDependencies) {
  return {
    async cancelAppointment(
      clinicId: string,
      actorUserId: string,
      appointmentId: string,
      input: CancelClinicAppointmentInput,
    ): Promise<ClinicAppointmentActionResponse> {
      const { response, cancelledAppt } = await runConfirmedAppointmentTransition({
        prisma,
        clinicId,
        actorUserId,
        actorRole: 'clinic_admin',
        appointmentId,
        kind: 'cancel',
        reason: input.reason,
        refundBoundary,
        now,
      });

      if (cancelledAppt) {
        await deliverClinicAdminCancellationEmails({
          prisma,
          emailService,
          clinicId,
          appt: cancelledAppt,
          refundRequired: response.refundRequired,
        });
      }
      return response;
    },

    async completeAppointment(
      clinicId: string,
      actorUserId: string,
      appointmentId: string,
    ): Promise<ClinicAppointmentActionResponse> {
      const { response } = await runConfirmedAppointmentTransition({
        prisma,
        clinicId,
        actorUserId,
        actorRole: 'clinic_admin',
        appointmentId,
        kind: 'complete',
        refundBoundary,
        now,
      });
      return response;
    },

    async markNoShowAppointment(
      clinicId: string,
      actorUserId: string,
      appointmentId: string,
    ): Promise<ClinicAppointmentActionResponse> {
      const { response } = await runConfirmedAppointmentTransition({
        prisma,
        clinicId,
        actorUserId,
        actorRole: 'clinic_admin',
        appointmentId,
        kind: 'no_show',
        refundBoundary,
        now,
      });
      return response;
    },
  };
}
