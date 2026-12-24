import type { ClinicResponse } from '@clivora/shared';
import { describe, expect, it } from 'vitest';
import {
  buildClinicSettingsPatchPayload,
  getInitialClinicSettingsValues,
  validateClinicSettingsValues,
} from './clinic-settings-form.utils';

const clinic: ClinicResponse = {
  id: '660e8400-e29b-41d4-a716-446655440000',
  name: 'Sunrise Health Clinic',
  slug: 'sunrise-health',
  timezone: 'Asia/Kolkata',
  cancellationHours: 24,
  minNoticeHours: 2,
  paymentMode: 'pay_at_clinic',
  isDemo: true,
  createdAt: '2026-12-20T10:00:00.000Z',
  updatedAt: '2026-12-23T12:00:00.000Z',
};

describe('clinic-settings-form.utils', () => {
  it('initializes form values from clinic response', () => {
    expect(getInitialClinicSettingsValues(clinic)).toEqual({
      name: 'Sunrise Health Clinic',
      timezone: 'Asia/Kolkata',
      paymentMode: 'pay_at_clinic',
      cancellationHours: '24',
      minNoticeHours: '2',
    });
  });

  it('validates fields using shared schema rules', () => {
    const valid = validateClinicSettingsValues({
      name: '  Sunrise Care  ',
      timezone: '  UTC  ',
      paymentMode: 'online_test',
      cancellationHours: '48',
      minNoticeHours: '4',
    });
    expect(valid).toEqual({
      success: true,
      data: {
        name: 'Sunrise Care',
        timezone: 'UTC',
        paymentMode: 'online_test',
        cancellationHours: 48,
        minNoticeHours: 4,
      },
    });

    const invalid = validateClinicSettingsValues({
      name: 'A',
      timezone: 'Bad/Zone',
      paymentMode: 'pay_at_clinic',
      cancellationHours: '-1',
      minNoticeHours: '',
    });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.fieldErrors.name).toBeTruthy();
      expect(invalid.fieldErrors.timezone).toBeTruthy();
      expect(invalid.fieldErrors.cancellationHours).toBeTruthy();
      expect(invalid.fieldErrors.minNoticeHours).toBe('Please enter a whole number of hours.');
    }

    const nonDecimalHours = validateClinicSettingsValues({
      name: 'Sunrise Care',
      timezone: 'UTC',
      paymentMode: 'pay_at_clinic',
      cancellationHours: '1e2',
      minNoticeHours: '0x10',
    });
    expect(nonDecimalHours.success).toBe(false);
    if (!nonDecimalHours.success) {
      expect(nonDecimalHours.fieldErrors.cancellationHours).toBe(
        'Please enter a whole number of hours.',
      );
      expect(nonDecimalHours.fieldErrors.minNoticeHours).toBe(
        'Please enter a whole number of hours.',
      );
    }
  });

  it('builds dirty-only patch payloads and rejects unchanged forms', () => {
    expect(
      buildClinicSettingsPatchPayload(clinic, {
        name: clinic.name,
        timezone: clinic.timezone,
        paymentMode: clinic.paymentMode,
        cancellationHours: clinic.cancellationHours,
        minNoticeHours: clinic.minNoticeHours,
      }),
    ).toEqual({ success: false, formError: 'No changes to save.' });

    expect(
      buildClinicSettingsPatchPayload(clinic, {
        name: 'Sunrise Care',
        timezone: clinic.timezone,
        paymentMode: 'online_test',
        cancellationHours: clinic.cancellationHours,
        minNoticeHours: clinic.minNoticeHours,
      }),
    ).toEqual({
      success: true,
      payload: { name: 'Sunrise Care', paymentMode: 'online_test' },
    });
  });
});
