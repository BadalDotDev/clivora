import type { PublicClinicDetail } from '@clivora/shared';
import { describe, expect, it } from 'vitest';
import { resolveInitialBookingSelection } from './booking-selection.utils';

const clinic: PublicClinicDetail = {
  name: 'Harborview Clinic',
  slug: 'harborview-clinic',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic',
  isDemo: true,
  branches: [{ id: 'b-1', name: 'Bandra', address: 'Hill Road', city: 'Mumbai', phone: null }],
  services: [
    {
      id: 's-1',
      name: 'General Consult',
      category: 'Primary',
      allowedVisitTypes: ['in_clinic', 'virtual'],
    },
  ],
  doctors: [
    {
      id: 'd-1',
      name: 'Dr. Nair',
      specialty: 'General Medicine',
      bio: null,
      photoUrl: null,
      yearsExperience: 8,
      languages: ['English'],
      slotMinutes: 30,
      bufferMinutes: 0,
      branchIds: ['b-1'],
      services: [{ serviceId: 's-1', pricePaise: 50000, visitTypes: ['virtual'] }],
    },
  ],
};

describe('resolveInitialBookingSelection', () => {
  it('prefills valid follow-up query selections', () => {
    expect(
      resolveInitialBookingSelection(clinic, {
        branchId: 'b-1',
        serviceId: 's-1',
        visitType: 'virtual',
        doctorId: 'd-1',
      }),
    ).toEqual({ branchId: 'b-1', serviceId: 's-1', visitType: 'virtual', doctorId: 'd-1' });
  });

  it('drops invalid branch, incompatible visit type, or unmatched doctor safely', () => {
    expect(
      resolveInitialBookingSelection(clinic, { branchId: 'unknown', serviceId: 's-1' }),
    ).toEqual({ branchId: '', serviceId: '', visitType: '', doctorId: '' });

    expect(
      resolveInitialBookingSelection(clinic, {
        branchId: 'b-1',
        serviceId: 's-1',
        visitType: 'in_clinic',
        doctorId: 'd-1',
      }),
    ).toEqual({ branchId: 'b-1', serviceId: 's-1', visitType: '', doctorId: '' });

    expect(
      resolveInitialBookingSelection(clinic, {
        branchId: 'b-1',
        serviceId: 's-1',
        visitType: 'virtual',
        doctorId: 'missing-doc',
      }),
    ).toEqual({ branchId: 'b-1', serviceId: 's-1', visitType: 'virtual', doctorId: '' });
  });
});
