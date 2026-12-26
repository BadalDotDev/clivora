import type { PublicClinicDetail } from '@clivora/shared';
import type { BookingSelectionState } from '../utils/booking-wizard.types';

export const testBranchA = '110e8400-e29b-41d4-a716-446655440000';
export const testBranchB = '220e8400-e29b-41d4-a716-446655440000';
export const testServiceGeneral = 'aa0e8400-e29b-41d4-a716-446655440000';
export const testServiceFollowUp = 'bb0e8400-e29b-41d4-a716-446655440000';
export const testDoctorA = '330e8400-e29b-41d4-a716-446655440000';
export const testDoctorB = '440e8400-e29b-41d4-a716-446655440000';

export const emptyBookingSelection: BookingSelectionState = {
  branchId: '',
  serviceId: '',
  visitType: '',
  doctorId: '',
};

export const selectionTestClinic: PublicClinicDetail = {
  name: 'Sunrise Health',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic',
  isDemo: true,
  branches: [
    { id: testBranchA, name: 'Main Branch', address: '12 MG Road', city: 'Bengaluru', phone: null },
    { id: testBranchB, name: 'Empty Branch', address: '99 HSR', city: 'Bengaluru', phone: null },
  ],
  services: [
    {
      id: testServiceGeneral,
      name: 'General Consultation',
      category: 'Primary Care',
      allowedVisitTypes: ['in_clinic', 'virtual'],
    },
    {
      id: testServiceFollowUp,
      name: 'Follow-up',
      category: null,
      allowedVisitTypes: ['virtual'],
    },
  ],
  doctors: [
    {
      id: testDoctorA,
      name: 'Dr. Asha',
      specialty: 'General Medicine',
      bio: 'Primary care specialist.',
      photoUrl: null,
      yearsExperience: 1,
      languages: ['English', 'Kannada'],
      slotMinutes: 30,
      bufferMinutes: 0,
      branchIds: [testBranchA],
      services: [
        { serviceId: testServiceGeneral, pricePaise: 50000, visitTypes: ['in_clinic', 'virtual'] },
        { serviceId: testServiceFollowUp, pricePaise: 30000, visitTypes: ['virtual'] },
      ],
    },
    {
      id: testDoctorB,
      name: null,
      specialty: 'Dermatology',
      bio: null,
      photoUrl: null,
      yearsExperience: 8,
      languages: [],
      slotMinutes: 20,
      bufferMinutes: 0,
      branchIds: [testBranchA],
      services: [{ serviceId: testServiceGeneral, pricePaise: 75000, visitTypes: ['in_clinic'] }],
    },
  ],
};
