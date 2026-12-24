'use client';

import {
  upsertDoctorServiceSchema,
  type DoctorServiceAssignmentResponse,
  type ServiceResponse,
  type VisitType,
} from '@clivora/shared';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useUpsertDoctorServiceMutation } from '@/features/doctors/hooks/use-doctor-mutations';
import { getDoctorErrorMessage } from '@/features/doctors/services/doctors.service';
import {
  ALL_VISIT_TYPES,
  VISIT_TYPE_LABELS,
  areVisitTypesEqual,
} from '@/features/doctors/utils/doctor-assignment.utils';
import {
  formatPaiseToInrInput,
  parseInrToPaise,
} from '@/features/doctors/utils/doctor-pricing.utils';
import { ApiError } from '@/lib/api/api-error';

export type DoctorServiceAssignmentFormProps = {
  mode: 'add' | 'edit';
  doctorId: string;
  availableServices: ServiceResponse[];
  service?: ServiceResponse;
  existingAssignment?: DoctorServiceAssignmentResponse;
  disabled?: boolean;
  onCancel: () => void;
  onSaved: (assignment: DoctorServiceAssignmentResponse, mode: 'add' | 'edit') => void;
  onSubmittingChange?: (isSubmitting: boolean) => void;
};

export function DoctorServiceAssignmentForm({
  mode,
  doctorId,
  availableServices,
  service,
  existingAssignment,
  disabled = false,
  onCancel,
  onSaved,
  onSubmittingChange,
}: DoctorServiceAssignmentFormProps) {
  const upsertMutation = useUpsertDoctorServiceMutation();
  const baseId = useId();
  const isEdit = mode === 'edit';

  const [selectedServiceId, setSelectedServiceId] = useState<string>(() =>
    isEdit
      ? (service?.id ?? existingAssignment?.serviceId ?? '')
      : (availableServices[0]?.id ?? ''),
  );
  const [priceInput, setPriceInput] = useState<string>(() =>
    isEdit && existingAssignment ? formatPaiseToInrInput(existingAssignment.pricePaise) : '',
  );
  const [selectedVisitTypes, setSelectedVisitTypes] = useState<VisitType[]>(() =>
    isEdit && existingAssignment ? [...existingAssignment.visitTypes] : [],
  );
  const [priceError, setPriceError] = useState<string | null>(null);
  const [visitTypesError, setVisitTypesError] = useState<string | null>(null);
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const isMountedRef = useRef(true);
  const currentDoctorIdRef = useRef(doctorId);
  const activeSubmitIdRef = useRef(0);
  const serviceSelectRef = useRef<HTMLSelectElement>(null);
  const priceInputRef = useRef<HTMLInputElement>(null);

  if (currentDoctorIdRef.current !== doctorId) {
    currentDoctorIdRef.current = doctorId;
    submittingRef.current = false;
    activeSubmitIdRef.current += 1;
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeSubmitIdRef.current += 1;
    };
  }, []);

  const activeService = isEdit
    ? service
    : availableServices.find((item) => item.id === selectedServiceId);
  const supportedVisitTypes = activeService?.allowedVisitTypes ?? [];
  const effectiveDisabled = disabled || isSubmitting || upsertMutation.isPending;

  const serviceFieldId = `${baseId}-service`;
  const priceFieldId = `${baseId}-price`;
  const priceHintId = `${priceFieldId}-hint`;
  const priceErrorId = priceError ? `${priceFieldId}-error` : undefined;
  const serviceErrorId = serviceError ? `${serviceFieldId}-error` : undefined;
  const visitTypesErrorId = visitTypesError ? `${baseId}-visit-types-error` : undefined;

  function handleServiceChange(nextServiceId: string) {
    setSelectedServiceId(nextServiceId);
    setServiceError(null);
    setVisitTypesError(null);
    setFormError(null);
    const nextService = availableServices.find((item) => item.id === nextServiceId);
    setSelectedVisitTypes((prev) =>
      nextService ? prev.filter((vt) => nextService.allowedVisitTypes.includes(vt)) : [],
    );
  }

  function handleToggleVisitType(visitType: VisitType) {
    const isSupported = supportedVisitTypes.includes(visitType);
    const isCurrentlySelected = selectedVisitTypes.includes(visitType);
    // Allow removing an unsupported existing selection, never newly selecting one.
    if (effectiveDisabled || (!isSupported && !isCurrentlySelected)) return;
    setVisitTypesError(null);
    setFormError(null);
    setSelectedVisitTypes((prev) =>
      prev.includes(visitType) ? prev.filter((item) => item !== visitType) : [...prev, visitType],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || effectiveDisabled) return;

    setServiceError(null);
    setPriceError(null);
    setVisitTypesError(null);
    setFormError(null);

    if (!activeService) {
      setServiceError('Select a service to assign.');
      serviceSelectRef.current?.focus();
      return;
    }

    if (!isEdit && !activeService.isActive) {
      setServiceError('Inactive services cannot be newly assigned.');
      serviceSelectRef.current?.focus();
      return;
    }

    const parsedPrice = parseInrToPaise(priceInput);
    const hasUnsupported = selectedVisitTypes.some(
      (visitType) => !activeService.allowedVisitTypes.includes(visitType),
    );

    if (!parsedPrice.success) setPriceError(parsedPrice.error);
    if (hasUnsupported) {
      setVisitTypesError('One or more selected visit types are not supported by this service.');
    }
    if (!parsedPrice.success || hasUnsupported) {
      if (!parsedPrice.success) priceInputRef.current?.focus();
      return;
    }

    const validated = upsertDoctorServiceSchema.safeParse({
      pricePaise: parsedPrice.pricePaise,
      visitTypes: selectedVisitTypes,
    });

    if (!validated.success) {
      const flattened = validated.error.flatten().fieldErrors;
      if (flattened.pricePaise?.[0]) {
        setPriceError(flattened.pricePaise[0]);
        priceInputRef.current?.focus();
      }
      if (flattened.visitTypes?.[0]) setVisitTypesError(flattened.visitTypes[0]);
      if (!flattened.pricePaise?.[0] && !flattened.visitTypes?.[0]) {
        setFormError(validated.error.issues[0]?.message ?? 'Please review the assignment details.');
      }
      return;
    }

    if (
      isEdit &&
      existingAssignment &&
      validated.data.pricePaise === existingAssignment.pricePaise &&
      areVisitTypesEqual(validated.data.visitTypes, existingAssignment.visitTypes)
    ) {
      setFormError('No changes to save.');
      return;
    }

    const submittedDoctorId = doctorId;
    const submitId = activeSubmitIdRef.current + 1;
    activeSubmitIdRef.current = submitId;
    submittingRef.current = true;
    setIsSubmitting(true);
    onSubmittingChange?.(true);

    const isCurrentSubmission = () =>
      isMountedRef.current &&
      currentDoctorIdRef.current === submittedDoctorId &&
      activeSubmitIdRef.current === submitId;

    try {
      const response = await upsertMutation.mutateAsync({
        doctorId: submittedDoctorId,
        serviceId: activeService.id,
        input: validated.data,
      });

      if (!isCurrentSubmission()) return;
      onSaved(response.assignment, mode);
    } catch (error) {
      if (!isCurrentSubmission()) return;

      if (error instanceof ApiError && error.code === 'validation_error') {
        const fieldPriceError = error.details?.pricePaise?.[0];
        const fieldVisitError = error.details?.visitTypes?.[0];
        const serverFormError = error.details?._form?.[0];

        if (fieldPriceError) setPriceError(fieldPriceError);
        if (fieldVisitError) setVisitTypesError(fieldVisitError);
        if (serverFormError) setFormError(serverFormError);
        if (fieldPriceError || fieldVisitError || serverFormError) return;
      }

      setFormError(getDoctorErrorMessage(error));
    } finally {
      if (isCurrentSubmission()) {
        submittingRef.current = false;
        setIsSubmitting(false);
        onSubmittingChange?.(false);
      }
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-border bg-surface-muted/40 p-4"
    >
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold text-text-primary">
          {isEdit ? `Edit ${service?.name ?? 'service assignment'}` : 'Add service assignment'}
        </h3>
        {isEdit && service && !service.isActive && (
          <p className="text-xs text-text-secondary">
            This service is inactive. You may update pricing or supported visit types, or cancel and
            remove the assignment.
          </p>
        )}
      </div>

      {formError && <Alert variant="danger">{formError}</Alert>}

      {!isEdit && (
        <div className="space-y-1.5">
          <label htmlFor={serviceFieldId} className="block text-sm font-medium text-text-primary">
            Service
          </label>
          <Select
            ref={serviceSelectRef}
            id={serviceFieldId}
            value={selectedServiceId}
            hasError={Boolean(serviceError)}
            disabled={effectiveDisabled}
            aria-invalid={Boolean(serviceError)}
            aria-describedby={serviceErrorId}
            onChange={(event) => handleServiceChange(event.target.value)}
          >
            {availableServices.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
          {serviceError && (
            <p id={serviceErrorId} className="text-xs text-danger">
              {serviceError}
            </p>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor={priceFieldId} className="block text-sm font-medium text-text-primary">
          Price (INR)
        </label>
        <Input
          ref={priceInputRef}
          id={priceFieldId}
          type="text"
          inputMode="decimal"
          placeholder="500.00"
          value={priceInput}
          hasError={Boolean(priceError)}
          disabled={effectiveDisabled}
          aria-invalid={Boolean(priceError)}
          aria-describedby={priceErrorId ? `${priceHintId} ${priceErrorId}` : priceHintId}
          onChange={(event) => {
            setPriceInput(event.target.value);
            if (priceError) setPriceError(null);
            if (formError) setFormError(null);
          }}
        />
        <p id={priceHintId} className="text-xs text-text-secondary">
          Non-negative amount with up to 2 decimal places (max ₹10,00,000.00).
        </p>
        {priceError && (
          <p id={priceErrorId} className="text-xs text-danger">
            {priceError}
          </p>
        )}
      </div>

      <fieldset className="space-y-2" aria-describedby={visitTypesErrorId}>
        <legend className="text-sm font-medium text-text-primary">Visit types</legend>
        <div className="flex flex-wrap gap-4">
          {ALL_VISIT_TYPES.map((visitType) => {
            const isSupported = supportedVisitTypes.includes(visitType);
            const isChecked = selectedVisitTypes.includes(visitType);
            const isOptionDisabled = effectiveDisabled || (!isSupported && !isChecked);
            const checkboxId = `${baseId}-visit-${visitType}`;

            return (
              <label
                key={visitType}
                htmlFor={checkboxId}
                className={[
                  'inline-flex items-center gap-2 text-sm',
                  isOptionDisabled
                    ? 'cursor-not-allowed text-text-secondary opacity-70'
                    : 'cursor-pointer text-text-primary',
                ].join(' ')}
              >
                <input
                  id={checkboxId}
                  type="checkbox"
                  checked={isChecked}
                  disabled={isOptionDisabled}
                  onChange={() => handleToggleVisitType(visitType)}
                  className="h-4 w-4 rounded border-border-strong text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed"
                />
                <span>
                  {VISIT_TYPE_LABELS[visitType]}
                  {!isSupported
                    ? isChecked
                      ? ' (not supported — uncheck to remove)'
                      : ' (not supported)'
                    : ''}
                </span>
              </label>
            );
          })}
        </div>
        {visitTypesError && (
          <p id={visitTypesErrorId} className="text-xs text-danger">
            {visitTypesError}
          </p>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isSubmitting || upsertMutation.isPending}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm" disabled={effectiveDisabled}>
          {isSubmitting || upsertMutation.isPending
            ? isEdit
              ? 'Saving changes…'
              : 'Adding service…'
            : isEdit
              ? 'Save service'
              : 'Add service'}
        </Button>
      </div>
    </form>
  );
}
