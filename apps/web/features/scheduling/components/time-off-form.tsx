'use client';

import {
  createClinicClosureSchema,
  createDoctorTimeOffSchema,
  type AffectedAppointmentPreview,
  type CreateClinicClosureInput,
  type CreateDoctorTimeOffInput,
  type DoctorAssignedBranch,
  type TimeOffCreatedResponse,
} from '@clivora/shared';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AffectedAppointmentsConfirm } from '@/features/scheduling/components/affected-appointments-dialog';
import { TimeOffFormFields } from '@/features/scheduling/components/time-off-form-fields';
import { extractAffectedAppointments } from '@/features/scheduling/services/scheduling.service';
import { getSchedulingErrorMessage } from '@/features/scheduling/utils/scheduling.utils';

type TimeOffFormProps = {
  mode: 'doctor_leave' | 'clinic_closure';
  branches: readonly DoctorAssignedBranch[];
  clinicTimezone?: string | undefined;
  disabled?: boolean;
  onSubmit: (
    input: CreateDoctorTimeOffInput | CreateClinicClosureInput,
  ) => Promise<TimeOffCreatedResponse>;
  onCreated: (result: TimeOffCreatedResponse) => void;
};

export function TimeOffForm({
  mode,
  branches,
  clinicTimezone,
  disabled = false,
  onSubmit,
  onCreated,
}: TimeOffFormProps) {
  const baseId = useId();
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [branchId, setBranchId] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [affectedPreview, setAffectedPreview] = useState<AffectedAppointmentPreview[] | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const effectiveDisabled = disabled || isSubmitting;

  async function submitWithConfirmation(confirmCancelAffected: boolean) {
    if (submittingRef.current || effectiveDisabled) return;

    const candidate = {
      startsOn,
      endsOn,
      ...(branchId ? { branchId } : {}),
      ...(reason.trim() ? { reason: reason.trim() } : {}),
      ...(confirmCancelAffected ? { confirmCancelAffected: true } : {}),
    };

    const schema =
      mode === 'clinic_closure' ? createClinicClosureSchema : createDoctorTimeOffSchema;
    const parsed = schema.safeParse(candidate);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please review the date range and try again.');
      return;
    }

    setError(null);
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const result = await onSubmit(parsed.data);
      setAffectedPreview(null);
      setStartsOn('');
      setEndsOn('');
      setBranchId('');
      setReason('');
      onCreated(result);
    } catch (err) {
      const preview = extractAffectedAppointments(err);
      if (preview && preview.length > 0) {
        setAffectedPreview(preview);
        return;
      }
      setError(getSchedulingErrorMessage(err));
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitWithConfirmation(false);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4">
      {error && <Alert variant="danger">{error}</Alert>}

      <TimeOffFormFields
        baseId={baseId}
        mode={mode}
        branches={branches}
        startsOn={startsOn}
        endsOn={endsOn}
        branchId={branchId}
        reason={reason}
        disabled={effectiveDisabled}
        onStartsOnChange={(value) => {
          setStartsOn(value);
          setAffectedPreview(null);
          if (error) setError(null);
        }}
        onEndsOnChange={(value) => {
          setEndsOn(value);
          setAffectedPreview(null);
          if (error) setError(null);
        }}
        onBranchIdChange={(value) => {
          setBranchId(value);
          setAffectedPreview(null);
        }}
        onReasonChange={setReason}
      />

      {affectedPreview ? (
        <AffectedAppointmentsConfirm
          appointments={affectedPreview}
          branches={branches}
          clinicTimezone={clinicTimezone}
          disabled={effectiveDisabled}
          onCancel={() => setAffectedPreview(null)}
          onConfirm={() => void submitWithConfirmation(true)}
        />
      ) : (
        <div className="flex justify-end border-t border-border pt-4">
          <Button type="submit" disabled={effectiveDisabled}>
            {isSubmitting ? 'Saving…' : mode === 'clinic_closure' ? 'Add closure' : 'Add leave'}
          </Button>
        </div>
      )}
    </form>
  );
}
