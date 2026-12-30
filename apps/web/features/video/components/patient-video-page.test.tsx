// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PatientVideoPage } from './patient-video-page';

const mockGetPatientStatus = vi.fn();
const mockJoinPatient = vi.fn();

vi.mock('../services/video.service', () => ({
  getPatientVideoStatus: (...args: unknown[]) => mockGetPatientStatus(...args),
  joinPatientVideo: (...args: unknown[]) => mockJoinPatient(...args),
  requestVideoRecovery: vi.fn(),
  verifyVideoRecovery: vi.fn(),
}));

vi.mock('../hooks/use-video-call', () => ({
  useVideoCall: () => ({
    status: 'idle',
    errorMessage: null,
    isMicMuted: false,
    isCamOff: false,
    hasRemoteVideo: false,
    hasRemoteParticipant: false,
    localContainerRef: { current: null },
    remoteContainerRef: { current: null },
    join: vi.fn(),
    leave: vi.fn(),
    toggleMic: vi.fn(),
    toggleCam: vi.fn(),
  }),
}));

const token = 'a1b2c3d4'.repeat(8);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

describe('PatientVideoPage', () => {
  it('extracts #token fragment once, immediately strips it from URL, and never persists it', async () => {
    window.history.replaceState(null, '', `/consult/sunrise-clinic#token=${token}`);
    mockGetPatientStatus.mockResolvedValue({
      consultation: {
        status: 'scheduled',
        doctorJoinedAt: null,
        patientJoinedAt: null,
        endedAt: null,
        canJoin: true,
        windowOpensAt: '2026-12-30T09:45:00.000Z',
        windowClosesAt: '2026-12-30T11:00:00.000Z',
      },
      appointment: {
        bookingReference: 'A1B2C3D4',
        startsAt: '2026-12-30T10:00:00.000Z',
        endsAt: '2026-12-30T10:30:00.000Z',
        clinicName: 'Sunrise Clinic',
        clinicTimezone: 'Asia/Kolkata',
        doctorLabel: 'Dr. Asha',
        serviceName: 'Video Consult',
      },
    });

    render(<PatientVideoPage clinicSlug="sunrise-clinic" />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Join consultation' })).toBeTruthy();
    });
    expect(window.location.hash).toBe('');
    expect(window.location.href).not.toContain(token);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(mockGetPatientStatus).toHaveBeenCalledWith(
      { clinicSlug: 'sunrise-clinic', manageToken: token },
      expect.any(AbortSignal),
    );
  });

  it('shows recovery panel when no token fragment is provided', async () => {
    window.history.replaceState(null, '', '/consult/sunrise-clinic');
    render(<PatientVideoPage clinicSlug="sunrise-clinic" />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Access your consultation' })).toBeTruthy();
    });
    expect(mockGetPatientStatus).not.toHaveBeenCalled();
  });
});
