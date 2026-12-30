import { randomUUID } from 'node:crypto';
import type { SlotHoldDbFixture } from './slot-hold.db.test-utils';

export async function seedMaintenanceVideoConsultations(
  fx: SlotHoldDbFixture,
  twoDaysAgo: Date,
  twoHoursFromNow: Date,
) {
  const baseAppt = {
    clinicId: fx.clinicId,
    branchId: fx.branchAId,
    doctorId: fx.doctorId,
    serviceId: fx.serviceId,
    patientId: fx.patientId,
    visitType: 'virtual' as const,
    status: 'confirmed' as const,
    holdExpiresAt: null,
    pricePaise: 50000,
    paymentMode: 'pay_at_clinic' as const,
  };
  const staleVcAppt = await fx.prisma.appointment.create({
    data: {
      ...baseAppt,
      startsAt: new Date(twoDaysAgo.getTime() - 30 * 60_000),
      endsAt: twoDaysAgo,
    },
  });
  const activeVcAppt = await fx.prisma.appointment.create({
    data: {
      ...baseAppt,
      startsAt: twoHoursFromNow,
      endsAt: new Date(twoHoursFromNow.getTime() + 30 * 60_000),
    },
  });
  const [staleVc, activeVc] = await Promise.all([
    fx.prisma.videoConsultation.create({
      data: {
        clinicId: fx.clinicId,
        appointmentId: staleVcAppt.id,
        channelName: `clv_old_${randomUUID().slice(0, 8)}`,
        status: 'live',
      },
    }),
    fx.prisma.videoConsultation.create({
      data: {
        clinicId: fx.clinicId,
        appointmentId: activeVcAppt.id,
        channelName: `clv_new_${randomUUID().slice(0, 8)}`,
        status: 'scheduled',
      },
    }),
  ]);
  return { staleVc, activeVc };
}
