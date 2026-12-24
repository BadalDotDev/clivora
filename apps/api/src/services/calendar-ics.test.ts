import { describe, expect, it } from 'vitest';
import { buildAppointmentIcs, escapeIcsText } from './calendar-ics';

describe('calendar-ics', () => {
  it('escapes RFC 5545 reserved characters and newlines', () => {
    expect(escapeIcsText('A, B; C\\D\r\nLine 2\nLine 3')).toBe(
      'A\\, B\\; C\\\\D\\nLine 2\\nLine 3',
    );
  });

  it('builds a valid VCALENDAR event without PII or tokens', () => {
    const ics = buildAppointmentIcs({
      appointmentId: '880e8400-e29b-41d4-a716-446655440000',
      clinicName: 'Sunrise, Health; Demo',
      clinicTimezone: 'Asia/Kolkata',
      doctorLabel: 'Dr. Asha Rao',
      serviceName: 'General Consult',
      visitType: 'in_clinic',
      branchName: 'Main Branch',
      branchAddress: '12, MG Road; Floor 2',
      branchCity: 'Bengaluru',
      startsAt: new Date('2026-06-15T04:00:00.000Z'),
      endsAt: new Date('2026-06-15T04:30:00.000Z'),
      generatedAt: new Date('2026-06-15T00:05:00.000Z'),
      paymentStatus: 'due_at_clinic',
    });

    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('UID:880e8400-e29b-41d4-a716-446655440000@clivora.app\r\n');
    expect(ics).toContain('DTSTART:20260615T040000Z\r\n');
    expect(ics).toContain('DTEND:20260615T043000Z\r\n');
    expect(ics).toContain('LOCATION:Main Branch\\, 12\\, MG Road\\; Floor 2\\, Bengaluru\r\n');
    expect(ics).toContain('SUMMARY:General Consult with Dr. Asha Rao - Sunrise\\, Health\\; Demo');
    expect(ics).toContain('END:VCALENDAR\r\n');
  });
});
