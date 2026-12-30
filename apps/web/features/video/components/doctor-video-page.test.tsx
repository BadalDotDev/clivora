// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DoctorVideoPage } from './doctor-video-page';

const mockGetDoctorStatus = vi.fn();
const mockJoinDoctor = vi.fn();
const mockEndDoctor = vi.fn();
const mockJoinCall = vi.fn();
const mockLeaveCall = vi.fn();

vi.mock('@/features/auth/hooks/use-auth', () => ({
  useAuth: () => ({
    status: 'authenticated',
    authenticatedRequest: vi.fn(),
  }),
}));

vi.mock('../services/video.service', () => ({
  getDoctorVideoStatus: (...args: unknown[]) => mockGetDoctorStatus(...args),
  joinDoctorVideo: (...args: unknown[]) => mockJoinDoctor(...args),
  endDoctorVideo: (...args: unknown[]) => mockEndDoctor(...args),
}));

vi.mock('../hooks/use-video-call', () => ({
  useVideoCall: () => ({
    status: 'connected',
    errorMessage: null,
    isMicMuted: false,
    isCamOff: false,
    hasRemoteVideo: false,
    hasRemoteParticipant: false,
    localContainerRef: { current: null },
    remoteContainerRef: { current: null },
    join: mockJoinCall,
    leave: mockLeaveCall,
    toggleMic: vi.fn(),
    toggleCam: vi.fn(),
  }),
}));

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('DoctorVideoPage', () => {
  it('requires confirmation before ending consultation and leaves the call', async () => {
    mockGetDoctorStatus.mockResolvedValue({
      consultation: {
        status: 'live',
        doctorJoinedAt: '2026-12-30T10:00:00.000Z',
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
    mockEndDoctor.mockResolvedValue({
      consultation: {
        status: 'ended',
        doctorJoinedAt: '2026-12-30T10:00:00.000Z',
        patientJoinedAt: null,
        endedAt: '2026-12-30T10:20:00.000Z',
        canJoin: false,
        windowOpensAt: '2026-12-30T09:45:00.000Z',
        windowClosesAt: '2026-12-30T11:00:00.000Z',
      },
    });

    render(<DoctorVideoPage appointmentId="33333333-3333-4333-8333-333333333333" />);
    fireEvent.click(screen.getByRole('button', { name: 'End consultation' }));
    expect(mockEndDoctor).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm end' }));
    await waitFor(() => {
      expect(mockEndDoctor).toHaveBeenCalledTimes(1);
    });
    expect(mockLeaveCall).toHaveBeenCalledTimes(1);
  });
});
