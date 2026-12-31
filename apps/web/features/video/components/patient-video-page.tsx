'use client';

import type { VideoJoinResponse } from '@clivora/shared';
import { ArrowLeft, Video } from 'lucide-react';
import Link from 'next/link';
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
    <div className="mx-auto max-w-5xl space-y-7 py-2 sm:py-4">
      <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Link
            href="/book"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
          >
            <ArrowLeft size={14} strokeWidth={2} aria-hidden="true" />
            Browse clinics
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
              Video consultation
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-subtle px-2.5 py-0.5 text-xs font-semibold text-brand">
              <Video size={12} strokeWidth={2} aria-hidden="true" />
              1:1 browser video
            </span>
          </div>
          <p className="text-sm text-text-secondary">
            Join your scheduled video room from this browser — no app required. Keep this tab open
            during your visit.
          </p>
        </div>
        <span className="shrink-0 self-start rounded-full border border-border bg-surface px-3 py-1 font-mono text-xs text-text-secondary sm:self-end">
          /consult/{clinicSlug}
        </span>
      </header>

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
