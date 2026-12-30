'use client';

import type { VideoJoinResponse } from '@clivora/shared';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageLoader } from '@/components/ui/page-loader';
import { usePatientVideoSession } from '../hooks/use-patient-video-session';
import { useVideoCall } from '../hooks/use-video-call';
import { useVideoTabGuard } from '../hooks/use-video-tab-guard';
import { getVideoErrorMessage } from '../services/video-errors';
import { joinPatientVideo } from '../services/video.service';
import { VideoPrejoinPanel } from './video-prejoin-panel';
import { VideoRecoveryPanel } from './video-recovery-panel';
import { VideoRoom } from './video-room';

export function PatientVideoPage({ clinicSlug }: { clinicSlug: string }) {
  const session = usePatientVideoSession(clinicSlug);
  const { manageToken, setAppointment, setConsultation, setShowRecovery, setError, loadStatus } =
    session;
  const [isJoining, setIsJoining] = useState(false);

  const guardKey = session.appointment
    ? `${clinicSlug}-${session.appointment.bookingReference}`
    : null;
  const tabGuard = useVideoTabGuard(guardKey, 'patient');

  const renewToken = useCallback(async () => {
    if (!manageToken) throw new Error('Reconnect using a recovery code.');
    const res = await joinPatientVideo({ clinicSlug, manageToken });
    setConsultation(res.consultation);
    return res.credentials;
  }, [clinicSlug, manageToken, setConsultation]);

  const call = useVideoCall({ onRenewToken: manageToken ? renewToken : undefined });

  const { markCallActive, takenOverElsewhere, duplicateDetected, takeoverHere } = tabGuard;
  const { status: callStatus, leave: leaveCall } = call;

  useEffect(() => {
    markCallActive(callStatus === 'connected' || callStatus === 'reconnecting');
  }, [callStatus, markCallActive]);

  useEffect(() => {
    if (takenOverElsewhere) void leaveCall();
  }, [takenOverElsewhere, leaveCall]);

  const handleJoin = useCallback(async () => {
    if (!manageToken || isJoining) return;
    setIsJoining(true);
    setError(null);
    try {
      const res = await joinPatientVideo({ clinicSlug, manageToken });
      setAppointment(res.appointment);
      setConsultation(res.consultation);
      await call.join(res.credentials);
    } catch (err) {
      setError(getVideoErrorMessage(err));
    } finally {
      setIsJoining(false);
    }
  }, [manageToken, isJoining, clinicSlug, call, setAppointment, setConsultation, setError]);

  const handleRecovered = useCallback(
    async (res: VideoJoinResponse) => {
      setAppointment(res.appointment);
      setConsultation(res.consultation);
      setShowRecovery(false);
      setError(null);
      await call.join(res.credentials);
    },
    [call, setAppointment, setConsultation, setShowRecovery, setError],
  );

  const inCall =
    call.status === 'joining' || call.status === 'connected' || call.status === 'reconnecting';

  useEffect(() => {
    if (
      inCall &&
      (session.consultation?.status === 'ended' || session.consultation?.status === 'cancelled')
    ) {
      void leaveCall();
    }
  }, [inCall, session.consultation?.status, leaveCall]);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="space-y-1">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-text-primary">
          Video consultation
        </h1>
        <p className="text-sm text-text-secondary">
          Join your appointment video room. Keep this tab open during your consultation.
        </p>
      </div>

      {(!session.initialized || session.isLoading) && (
        <PageLoader compact label="Loading consultation details…" />
      )}
      {takenOverElsewhere && (
        <Alert variant="warning">This consultation was opened in another browser tab.</Alert>
      )}
      {session.error && !session.appointment && <Alert variant="danger">{session.error}</Alert>}

      {session.initialized && !session.isLoading && session.showRecovery && !inCall && (
        <VideoRecoveryPanel
          clinicSlug={clinicSlug}
          onRecovered={(res) => void handleRecovered(res)}
        />
      )}

      {session.appointment && session.consultation && !session.showRecovery && !inCall && (
        <div className="space-y-3">
          <VideoPrejoinPanel
            appointment={session.appointment}
            consultation={session.consultation}
            role="patient"
            isJoining={isJoining}
            duplicateTab={duplicateDetected}
            errorMessage={session.error ?? call.errorMessage}
            onJoin={() => void handleJoin()}
            onTakeover={() => {
              takeoverHere();
              void handleJoin();
            }}
          />
          {!manageToken && (
            <Button type="button" variant="outline" onClick={() => setShowRecovery(true)}>
              Get a new access code
            </Button>
          )}
        </div>
      )}

      {inCall && (
        <VideoRoom
          status={call.status}
          errorMessage={session.error ?? call.errorMessage}
          remoteLabel={session.appointment?.doctorLabel ?? 'Doctor'}
          localContainerRef={call.localContainerRef}
          remoteContainerRef={call.remoteContainerRef}
          hasRemoteVideo={call.hasRemoteVideo}
          hasRemoteParticipant={call.hasRemoteParticipant}
          isMicMuted={call.isMicMuted}
          isCamOff={call.isCamOff}
          isDoctor={false}
          onToggleMic={() => void call.toggleMic()}
          onToggleCam={() => void call.toggleCam()}
          onLeave={() => {
            void call.leave();
            if (manageToken) void loadStatus(manageToken);
            else setShowRecovery(true);
          }}
        />
      )}
    </div>
  );
}
