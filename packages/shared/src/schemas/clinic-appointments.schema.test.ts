import { describe, expect, it } from 'vitest';
import {
  cancelClinicAppointmentSchema,
  clinicAppointmentDetailResponseSchema,
  clinicAppointmentsQuerySchema,
} from './clinic-appointments.schema';

const uuidA = '110e8400-e29b-41d4-a716-446655440000';
const uuidB = '220e8400-e29b-41d4-a716-446655440000';
const uuidC = '330e8400-e29b-41d4-a716-446655440000';

describe('clinic-appointments schemas', () => {
  it('validates and defaults listing query filters', () => {
    expect(clinicAppointmentsQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(
      clinicAppointmentsQuerySchema.parse({
        dateFrom: '2026-06-15',
        dateTo: '2026-06-20',
        branchId: uuidA,
        doctorId: uuidB,
        serviceId: uuidC,
        status: 'confirmed',
        visitType: 'virtual',
        paymentStatus: 'paid',
        search: '  Asha Rao  ',
        page: '2',
        pageSize: '50',
      }),
    ).toMatchObject({ search: 'Asha Rao', page: 2, pageSize: 50 });
  });

  it('rejects inverted date ranges, oversized pageSize/search, and clinicId injection', () => {
    const badQueries = [
      { dateFrom: '2026-06-20', dateTo: '2026-06-15' },
      { dateFrom: 'not-a-date' },
      { pageSize: 51 },
      { page: 0 },
      { search: 'x'.repeat(101) },
      { search: '   ' },
      { clinicId: uuidA },
      { unknownField: true },
    ];
    for (const bad of badQueries) {
      expect(clinicAppointmentsQuerySchema.safeParse(bad).success).toBe(false);
    }
  });

  it('validates cancellation reason and rejects extra fields', () => {
    expect(cancelClinicAppointmentSchema.parse({})).toEqual({});
    expect(cancelClinicAppointmentSchema.parse({ reason: '  Clinic closed  ' })).toEqual({
      reason: 'Clinic closed',
    });
    expect(cancelClinicAppointmentSchema.safeParse({ reason: '   ' }).success).toBe(false);
    expect(cancelClinicAppointmentSchema.safeParse({ reason: 'x'.repeat(301) }).success).toBe(
      false,
    );
    expect(cancelClinicAppointmentSchema.safeParse({ paymentStatus: 'refunded' }).success).toBe(
      false,
    );
  });

  it('rejects token hashes or unexpected fields on detail responses', () => {
    const validDetail = {
      appointment: {
        id: uuidA,
        bookingReference: '110E8400',
        status: 'confirmed' as const,
        paymentMode: 'online_test' as const,
        paymentStatus: 'paid' as const,
        pricePaise: 50000,
        currency: 'INR' as const,
        visitType: 'in_clinic' as const,
        startsAt: '2026-06-15T04:00:00.000Z',
        endsAt: '2026-06-15T04:30:00.000Z',
        patient: { name: 'Asha Rao', email: 'asha@clivora.test', phone: '+91 9876543210' },
        doctor: { id: uuidB, name: 'Dr. Asha', specialty: 'General', slotMinutes: 30 },
        branch: { id: uuidC, name: 'Main', city: 'Bengaluru', address: '12 MG Rd', phone: null },
        service: { id: uuidA, name: 'Consult', category: null },
        refundRequired: false,
        refundedPaise: 0,
        reason: null,
        createdAt: '2026-06-14T00:00:00.000Z',
        updatedAt: '2026-06-14T00:00:00.000Z',
        auditHistory: [],
      },
    };
    expect(clinicAppointmentDetailResponseSchema.safeParse(validDetail).success).toBe(true);
    expect(
      clinicAppointmentDetailResponseSchema.safeParse({
        appointment: { ...validDetail.appointment, manageTokenHash: 'secret' },
      }).success,
    ).toBe(false);
  });
});
