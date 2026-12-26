import type { PublicClinicDetail } from '@clivora/shared';
import { describe, expect, it } from 'vitest';
import {
  formatClinicDateHeading,
  getDoctorsForSelection,
  getPaymentModeLabel,
  getServicesForBranch,
  getVisitTypeLabel,
  getVisitTypesForBranchService,
} from './booking-selection.utils';

const branchA = '110e8400-e29b-41d4-a716-446655440000';
const branchB = '220e8400-e29b-41d4-a716-446655440000';
const serviceGeneral = 'aa0e8400-e29b-41d4-a716-446655440000';
const serviceVideo = 'bb0e8400-e29b-41d4-a716-446655440000';
const serviceMismatch = 'cc0e8400-e29b-41d4-a716-446655440000';
const doctorA = '330e8400-e29b-41d4-a716-446655440000';
const doctorB = '440e8400-e29b-41d4-a716-446655440000';

const clinic: PublicClinicDetail = {
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic',
  isDemo: true,
  branches: [
    { id: branchA, name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru', phone: null },
    { id: branchB, name: 'East Branch', address: '99 Indiranagar', city: 'Bengaluru', phone: null },
  ],
  services: [
    {
      id: serviceGeneral,
      name: 'General Consultation',
      category: 'Primary Care',
      allowedVisitTypes: ['in_clinic', 'virtual'],
    },
    {
      id: serviceVideo,
      name: 'Follow-up Video',
      category: null,
      allowedVisitTypes: ['virtual'],
    },
    {
      id: serviceMismatch,
      name: 'In-clinic Only',
      category: null,
      allowedVisitTypes: ['in_clinic'],
    },
  ],
  doctors: [
    {
      id: doctorA,
      name: 'Dr. Asha',
      specialty: 'General Medicine',
      bio: null,
      photoUrl: null,
      yearsExperience: 10,
      languages: ['English', 'Kannada'],
      slotMinutes: 30,
      bufferMinutes: 0,
      branchIds: [branchA],
      services: [
        { serviceId: serviceGeneral, pricePaise: 50000, visitTypes: ['in_clinic', 'virtual'] },
        { serviceId: serviceMismatch, pricePaise: 40000, visitTypes: ['virtual'] },
      ],
    },
    {
      id: doctorB,
      name: 'Dr. Vikram',
      specialty: 'Family Medicine',
      bio: null,
      photoUrl: null,
      yearsExperience: 6,
      languages: ['English'],
      slotMinutes: 20,
      bufferMinutes: 5,
      branchIds: [branchB],
      services: [{ serviceId: serviceVideo, pricePaise: 30000, visitTypes: ['virtual'] }],
    },
  ],
};

describe('booking-selection.utils', () => {
  it('filters services by branch and excludes incompatible visit-type intersections', () => {
    expect(getServicesForBranch(clinic, '').map((s) => s.id)).toEqual([]);
    expect(getServicesForBranch(clinic, branchA).map((s) => s.id)).toEqual([serviceGeneral]);
    expect(getServicesForBranch(clinic, branchB).map((s) => s.id)).toEqual([serviceVideo]);
  });

  it('derives supported visit types in canonical order for branch and service', () => {
    expect(getVisitTypesForBranchService(clinic, branchA, serviceGeneral)).toEqual([
      'in_clinic',
      'virtual',
    ]);
    expect(getVisitTypesForBranchService(clinic, branchA, serviceMismatch)).toEqual([]);
    expect(getVisitTypesForBranchService(clinic, branchB, serviceVideo)).toEqual(['virtual']);
    expect(getVisitTypesForBranchService(clinic, '', serviceGeneral)).toEqual([]);
  });

  it('returns matching doctor-offer pairs for valid branch, service, and visit type', () => {
    expect(
      getDoctorsForSelection(clinic, {
        branchId: branchA,
        serviceId: serviceGeneral,
        visitType: 'virtual',
      }).map((m) => ({ id: m.doctor.id, pricePaise: m.offer.pricePaise })),
    ).toEqual([{ id: doctorA, pricePaise: 50000 }]);

    expect(
      getDoctorsForSelection(clinic, {
        branchId: branchA,
        serviceId: serviceMismatch,
        visitType: 'virtual',
      }),
    ).toEqual([]);
    expect(
      getDoctorsForSelection(clinic, {
        branchId: branchA,
        serviceId: serviceGeneral,
        visitType: '',
      }),
    ).toEqual([]);
  });

  it('deduplicates visit types in canonical order across multiple doctors and ignores unknown IDs', () => {
    const unknownId = '990e8400-e29b-41d4-a716-446655440000';
    const multiDoctorClinic: PublicClinicDetail = {
      ...clinic,
      doctors: [
        {
          ...clinic.doctors[0]!,
          services: [{ serviceId: serviceGeneral, pricePaise: 50000, visitTypes: ['virtual'] }],
        },
        {
          ...clinic.doctors[1]!,
          branchIds: [branchA],
          services: [
            { serviceId: serviceGeneral, pricePaise: 60000, visitTypes: ['virtual', 'in_clinic'] },
          ],
        },
      ],
    };

    expect(getServicesForBranch(multiDoctorClinic, unknownId)).toEqual([]);
    expect(getVisitTypesForBranchService(multiDoctorClinic, branchA, unknownId)).toEqual([]);
    expect(getVisitTypesForBranchService(multiDoctorClinic, branchA, serviceGeneral)).toEqual([
      'in_clinic',
      'virtual',
    ]);
    expect(getServicesForBranch(multiDoctorClinic, branchA).map((s) => s.id)).toEqual([
      serviceGeneral,
    ]);
  });

  it('formats local date headings and booking labels safely', () => {
    expect(formatClinicDateHeading('2026-06-15')).toBe('Mon, 15 Jun');
    expect(formatClinicDateHeading('not-a-date')).toBe('not-a-date');
    expect(getPaymentModeLabel('online_test')).toBe('Online test payment');
    expect(getPaymentModeLabel('pay_at_clinic')).toBe('Pay at clinic');
    expect(getVisitTypeLabel('virtual')).toBe('Video consultation');
    expect(getVisitTypeLabel('in_clinic')).toBe('In-clinic visit');
  });
});
