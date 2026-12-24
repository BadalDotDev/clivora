import type { ServiceResponse } from '@clivora/shared';
import { describe, expect, it } from 'vitest';
import {
  buildServicePatchPayload,
  getInitialServiceFormValues,
  validateServiceFormValues,
} from './service-form.utils';

const baseService: ServiceResponse = {
  id: 'aa0e8400-e29b-41d4-a716-446655440000',
  name: 'General Consultation',
  category: 'Primary Care',
  allowedVisitTypes: ['in_clinic', 'virtual'],
  isActive: true,
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};

describe('service-form.utils', () => {
  it('initializes create and edit values cleanly', () => {
    expect(getInitialServiceFormValues(null)).toEqual({
      name: '',
      category: '',
      allowedVisitTypes: ['in_clinic'],
    });
    expect(getInitialServiceFormValues(baseService)).toEqual({
      name: 'General Consultation',
      category: 'Primary Care',
      allowedVisitTypes: ['in_clinic', 'virtual'],
    });
  });

  it('omits blank category on create and converts blank category to null on edit', () => {
    expect(
      validateServiceFormValues(
        { name: '  ECG  ', category: '   ', allowedVisitTypes: ['in_clinic'] },
        false,
      ),
    ).toEqual({
      success: true,
      data: { name: 'ECG', allowedVisitTypes: ['in_clinic'] },
    });

    expect(
      validateServiceFormValues(
        { name: 'ECG', category: '   ', allowedVisitTypes: ['in_clinic'] },
        true,
      ),
    ).toEqual({
      success: true,
      data: { name: 'ECG', category: null, allowedVisitTypes: ['in_clinic'] },
    });
  });

  it('requires name and at least one visit type', () => {
    const result = validateServiceFormValues(
      { name: '   ', category: 'Care', allowedVisitTypes: [] },
      false,
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors.name).toBe('Service name is required.');
      expect(result.fieldErrors.allowedVisitTypes).toBe('Select at least one visit type.');
    }
  });

  it('builds dirty-only PATCH payloads and rejects unchanged submissions', () => {
    expect(
      buildServicePatchPayload(baseService, {
        name: 'General Consultation',
        category: 'Primary Care',
        allowedVisitTypes: ['virtual', 'in_clinic'],
      }),
    ).toEqual({ success: false, formError: 'No changes to save.' });

    expect(
      buildServicePatchPayload(baseService, {
        name: 'General Consultation',
        category: null,
        allowedVisitTypes: ['in_clinic'],
      }),
    ).toEqual({
      success: true,
      payload: { category: null, allowedVisitTypes: ['in_clinic'] },
    });
  });
});
