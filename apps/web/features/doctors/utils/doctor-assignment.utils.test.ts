import type { BranchResponse } from '@clivora/shared';
import { describe, expect, it } from 'vitest';
import {
  areIdSetsEqual,
  areVisitTypesEqual,
  combineRefreshWarnings,
  formatVisitTypeLabel,
  getBranchRestrictionReason,
} from './doctor-assignment.utils';

const activeBranch: BranchResponse = {
  id: '110e8400-e29b-41d4-a716-446655440000',
  name: 'Active Branch',
  address: 'Main Road',
  city: 'Bengaluru',
  phone: null,
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

const inactiveBranch: BranchResponse = {
  ...activeBranch,
  id: '220e8400-e29b-41d4-a716-446655440000',
  name: 'Inactive Branch',
  isActive: false,
};

describe('doctor-assignment.utils', () => {
  it('formats visit type labels consistently', () => {
    expect(formatVisitTypeLabel('in_clinic')).toBe('In-clinic');
    expect(formatVisitTypeLabel('virtual')).toBe('Virtual');
  });

  it('compares ID lists against sets independent of ordering and rejects duplicates', () => {
    const target = new Set(['a', 'b']);
    expect(areIdSetsEqual(['b', 'a'], target)).toBe(true);
    expect(areIdSetsEqual(['a'], target)).toBe(false);
    expect(areIdSetsEqual(['a', 'c'], target)).toBe(false);
    expect(areIdSetsEqual(['a', 'a'], target)).toBe(false);
    expect(areIdSetsEqual(['a', 'a'], new Set(['a']))).toBe(false);
    expect(areIdSetsEqual([], new Set())).toBe(true);
  });

  it('compares visit type arrays independent of ordering and rejects duplicates', () => {
    expect(areVisitTypesEqual(['virtual', 'in_clinic'], ['in_clinic', 'virtual'])).toBe(true);
    expect(areVisitTypesEqual(['virtual'], ['in_clinic', 'virtual'])).toBe(false);
    expect(areVisitTypesEqual(['virtual'], ['in_clinic'])).toBe(false);
    expect(areVisitTypesEqual(['virtual', 'virtual'], ['virtual', 'in_clinic'])).toBe(false);
    expect(areVisitTypesEqual(['virtual', 'in_clinic'], ['virtual', 'virtual'])).toBe(false);
    expect(areVisitTypesEqual(['virtual', 'virtual'], ['virtual'])).toBe(false);
  });

  it('returns accurate branch restriction messages for inactive doctors and branches', () => {
    expect(getBranchRestrictionReason(activeBranch, true, true)).toBeNull();
    expect(getBranchRestrictionReason(activeBranch, true, false)).toBeNull();
    expect(getBranchRestrictionReason(activeBranch, false, true)).toBeNull();
    expect(getBranchRestrictionReason(activeBranch, false, false)).toBe(
      'Reactivate the doctor to assign new branches.',
    );
    expect(getBranchRestrictionReason(inactiveBranch, true, true)).toBe(
      'Inactive branch. Keep selected or uncheck to remove.',
    );
    expect(getBranchRestrictionReason(inactiveBranch, false, true)).toBe(
      'Inactive branch. Keep selected or uncheck to remove.',
    );
    expect(getBranchRestrictionReason(inactiveBranch, true, false)).toBe(
      'Inactive branch cannot be newly assigned.',
    );
    expect(getBranchRestrictionReason(inactiveBranch, false, false)).toBe(
      'Inactive branch cannot be newly assigned.',
    );
  });

  it('combines non-empty refresh warnings and returns null when none exist', () => {
    expect(combineRefreshWarnings([null, null])).toBeNull();
    expect(combineRefreshWarnings(['First warning.', null])).toBe('First warning.');
    expect(combineRefreshWarnings(['First warning.', 'Second warning.'])).toBe(
      'First warning. Second warning.',
    );
  });
});
