'use client';

import type { VideoAppointmentSummary, VideoSessionSummary } from '@clivora/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/page-loader';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { useVideoCall } from '../hooks/use-video-call';
import { useVideoTabGuard } from '../hooks/use-video-tab-guard';
import { getVideoErrorMessage } from '../services/video-errors';
import { endDoctorVideo, getDoctorVideoStatus, joinDoctorVideo } from '../services/video.service';
import { VideoPrejoinPanel } from './video-prejoin-panel';
import { VideoRoom } from './video-room';

export function DoctorVideoPage({ appointmentId }: { appointmentId: string }) {
  const { authenticatedRequest, status: authStatus } = useAuth();
  const [appointment, setAppointment] = useState<VideoAppointmentSummary | null>(null);
  const [consultation, setConsultation] = useState<VideoSessionSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isJoining, setIsJoining] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tabGuard = useVideoTabGuard(appointmentId, 'doctor');

  const renewToken = useCallback(async () => {
    const res = await joinDoctorVideo(authenticatedRequest, appointmentId);
    setConsultation(res.consultation);
    return res.credentials;
  }, [authenticatedRequest, appointmentId]);

  const call = useVideoCall({ onRenewToken: renewToken });

  const loadStatus = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await getDoctorVideoStatus(authenticatedRequest, appointmentId, signal);
        setAppointment(res.appointment);
        setConsultation(res.consultation);
        setError(null);
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setError(getVideoErrorMessage(err));
      } finally {
        setIsLoading(false);
      }
    },
    [authenticatedRequest, appointmentId],
  );

  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    const controller = new AbortController();
    void loadStatus(controller.signal);
    return () => controller.abort();
  }, [authStatus, loadStatus]);

  const { markCallActive, takenOverElsewhere, duplicateDetected, takeoverHere } = tabGuard;
  const { status: callStatus, leave: leaveCall } = call;

  useEffect(() => {
    markCallActive(callStatus === 'connected' || callStatus === 'reconnecting');
  }, [callStatus, markCallActive]);

  useEffect(() => {
    if (takenOverElsewhere) {
      void leaveCall();
    }
  }, [takenOverElsewhere, leaveCall]);

  const handleJoin = useCallback(async () => {
    if (isJoining) return;
    setIsJoining(true);
    setError(null);
    try {
      const res = await joinDoctorVideo(authenticatedRequest, appointmentId);
      setAppointment(res.appointment);
      setConsultation(res.consultation);
      await call.join(res.credentials);
    } catch (err) {
      setError(getVideoErrorMessage(err));
    } finally {
      setIsJoining(false);
    }
  }, [isJoining, authenticatedRequest, appointmentId, call]);

  const handleEnd = useCallback(async () => {
    if (isEnding) return;
    setIsEnding(true);
    setError(null);
    try {
      const res = await endDoctorVideo(authenticatedRequest, appointmentId);
      setConsultation(res.consultation);
      await call.leave();
    } catch (err) {
      setError(getVideoErrorMessage(err));
    } finally {
      setIsEnding(false);
    }
  }, [isEnding, authenticatedRequest, appointmentId, call]);

  const inCall =
    call.status === 'joining' || call.status === 'connected' || call.status === 'reconnecting';

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-text-primary">
            Video consultation
          </h1>
          <p className="text-sm text-text-secondary">Conduct your scheduled virtual appointment.</p>
        </div>
        <Link
          href={`/doctor/appointments?selected=${encodeURIComponent(appointmentId)}`}
          className="text-sm font-medium text-brand hover:underline"
        >
          Back to appointment
        </Link>
      </div>

      {isLoading && <PageLoader compact label="Loading consultation details…" />}
      {!isLoading && !appointment && error && (
        <div className="space-y-3">
          <Alert variant="danger">{error}</Alert>
          <Button type="button" variant="outline" onClick={() => void loadStatus()}>
            Retry
          </Button>
        </div>
      )}

      {takenOverElsewhere && (
        <Alert variant="warning">
          This consultation was moved to another browser tab on your device.
        </Alert>
      )}

      {appointment && consultation && !inCall && (
        <VideoPrejoinPanel
          appointment={appointment}
          consultation={consultation}
          role="doctor"
          isJoining={isJoining}
          duplicateTab={duplicateDetected}
          errorMessage={error ?? call.errorMessage}
          onJoin={() => void handleJoin()}
          onTakeover={() => {
            takeoverHere();
            void handleJoin();
          }}
        />
      )}

      {inCall && (
        <VideoRoom
          status={call.status}
          errorMessage={error ?? call.errorMessage}
          remoteLabel="Patient"
          localContainerRef={call.localContainerRef}
          remoteContainerRef={call.remoteContainerRef}
          hasRemoteVideo={call.hasRemoteVideo}
          hasRemoteParticipant={call.hasRemoteParticipant}
          isMicMuted={call.isMicMuted}
          isCamOff={call.isCamOff}
          isDoctor
          isEnding={isEnding}
          onToggleMic={() => void call.toggleMic()}
          onToggleCam={() => void call.toggleCam()}
          onLeave={() => {
            void call.leave();
            void loadStatus();
          }}
          onEndConsultation={() => void handleEnd()}
        />
      )}
    </div>
  );
}
