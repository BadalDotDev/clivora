import { describe, expect, it } from 'vitest';
import {
  createClinicClosureSchema,
  createDoctorTimeOffSchema,
  timeOffIdParamSchema,
  timeOffListResponseSchema,
} from './time-off.schema';

const branchId = '110e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const timeOffId = '550e8400-e29b-41d4-a716-446655440000';

describe('time-off schemas', () => {
  it('accepts valid single-day and multi-day doctor leave and rejects client doctorId/clinicId', () => {
    expect(
      createDoctorTimeOffSchema.safeParse({
        startsOn: '2026-06-15',
        endsOn: '2026-06-15',
        reason: '  Conference  ',
      }).success,
    ).toBe(true);

    expect(
      createDoctorTimeOffSchema.safeParse({
        startsOn: '2026-06-15',
        endsOn: '2026-06-16',
        doctorId,
      }).success,
    ).toBe(false);

    expect(
      createDoctorTimeOffSchema.safeParse({
        startsOn: '2026-06-16',
        endsOn: '2026-06-15',
      }).success,
    ).toBe(false);
  });

  it('validates clinic-wide and branch-specific closure payloads and calendar dates', () => {
    expect(
      createClinicClosureSchema.safeParse({
        startsOn: '2026-06-15',
        endsOn: '2026-06-17',
        branchId: null,
        confirmCancelAffected: true,
      }).success,
    ).toBe(true);

    expect(
      createClinicClosureSchema.safeParse({
        startsOn: '2026-02-30',
        endsOn: '2026-02-30',
        branchId,
      }).success,
    ).toBe(false);
  });

  it('validates ID params and response schemas strictly', () => {
    expect(timeOffIdParamSchema.safeParse({ id: timeOffId }).success).toBe(true);
    expect(timeOffIdParamSchema.safeParse({ id: 'invalid' }).success).toBe(false);

    const row = {
      id: timeOffId,
      doctorId,
      branchId: null,
      startsOn: '2026-06-15',
      endsOn: '2026-06-15',
      reason: 'Leave',
      createdAt: '2026-12-24T10:00:00.000Z',
    };
    expect(timeOffListResponseSchema.safeParse({ timeOffs: [row] }).success).toBe(true);
    expect(
      timeOffListResponseSchema.safeParse({
        timeOffs: [{ ...row, clinicId: '660e8400-e29b-41d4-a716-446655440000' }],
      }).success,
    ).toBe(false);
  });
});
