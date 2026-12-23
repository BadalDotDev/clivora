import type {
  ClinicResponse,
  CreateClinicInput,
  PaymentMode,
  UpdateClinicInput,
} from '@clivora/shared';

export type ClinicFormFieldName =
  'name' | 'slug' | 'timezone' | 'paymentMode' | 'cancellationHours' | 'minNoticeHours';

export type ClinicFormFieldErrors = Partial<Record<ClinicFormFieldName, string>>;

export type ClinicFormValues = {
  name: string;
  slug: string;
  timezone: string;
  cancellationHours: string;
  minNoticeHours: string;
  paymentMode: PaymentMode;
};

type ClinicFormBaseProps = {
  onCancel?: () => void;
  isSubmitting?: boolean;
  error?: string | null;
};

export type ClinicFormProps =
  | (ClinicFormBaseProps & {
      mode: 'create';
      onSubmit: (input: CreateClinicInput) => Promise<void>;
    })
  | (ClinicFormBaseProps & {
      mode: 'edit';
      clinic: ClinicResponse;
      onSubmit: (input: UpdateClinicInput) => Promise<void>;
    });
