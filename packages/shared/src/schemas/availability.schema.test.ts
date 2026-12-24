import { describe, expect, it } from 'vitest';
import {
  availabilityListResponseSchema,
  availabilityRuleInputSchema,
  doLocalTimeBlocksOverlap,
  replaceAvailabilitySchema,
} from './availability.schema';

const branchA = '110e8400-e29b-41d4-a716-446655440000';
const branchB = '220e8400-e29b-41d4-a716-446655440000';
const doctorId = '330e8400-e29b-41d4-a716-446655440000';
const ruleId = '440e8400-e29b-41d4-a716-446655440000';

describe('availability schemas', () => {
  it('validates individual availability blocks and start < end', () => {
    expect(
      availabilityRuleInputSchema.safeParse({
        branchId: branchA,
        weekday: 1,
        startTime: '09:00',
        endTime: '12:00',
      }).success,
    ).toBe(true);

    expect(
      availabilityRuleInputSchema.safeParse({
        branchId: branchA,
        weekday: 1,
        startTime: '12:00',
        endTime: '12:00',
      }).success,
    ).toBe(false);

    expect(
      availabilityRuleInputSchema.safeParse({
        branchId: branchA,
        weekday: 7,
        startTime: '09:00',
        endTime: '12:00',
      }).success,
    ).toBe(false);
  });

  it('rejects overlapping blocks on the same weekday across branches while allowing adjacent blocks', () => {
    expect(
      doLocalTimeBlocksOverlap(
        { startTime: '09:00', endTime: '12:00' },
        { startTime: '12:00', endTime: '15:00' },
      ),
    ).toBe(false);

    expect(
      replaceAvailabilitySchema.safeParse({
        rules: [
          { branchId: branchA, weekday: 1, startTime: '09:00', endTime: '12:00' },
          { branchId: branchB, weekday: 1, startTime: '12:00', endTime: '15:00' },
          { branchId: branchB, weekday: 2, startTime: '09:00', endTime: '12:00' },
        ],
      }).success,
    ).toBe(true);

    expect(
      replaceAvailabilitySchema.safeParse({
        rules: [
          { branchId: branchA, weekday: 1, startTime: '09:00', endTime: '12:00' },
          { branchId: branchB, weekday: 1, startTime: '11:30', endTime: '15:00' },
        ],
      }).success,
    ).toBe(false);
  });

  it('validates response schemas strictly without exposing clinicId', () => {
    const valid = {
      id: ruleId,
      doctorId,
      branchId: branchA,
      weekday: 1,
      startTime: '09:00',
      endTime: '12:00',
      createdAt: '2026-12-24T10:00:00.000Z',
    };
    expect(availabilityListResponseSchema.safeParse({ rules: [valid] }).success).toBe(true);
    expect(
      availabilityListResponseSchema.safeParse({
        rules: [{ ...valid, clinicId: '660e8400-e29b-41d4-a716-446655440000' }],
      }).success,
    ).toBe(false);
  });
});
