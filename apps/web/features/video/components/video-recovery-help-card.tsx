import { KeyRound, ShieldCheck, Video } from 'lucide-react';
import Link from 'next/link';

export function VideoRecoveryHelpCard() {
  return (
    <aside className="space-y-4 rounded-2xl border border-border bg-surface-muted/60 p-6 lg:col-span-5">
      <h3 className="font-display text-base font-semibold text-text-primary">Before you join</h3>
      <ul className="space-y-3 text-sm text-text-secondary">
        <li className="flex items-start gap-2.5">
          <KeyRound
            size={16}
            strokeWidth={1.75}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-brand"
          />
          <span>
            Find your{' '}
            <strong className="font-semibold text-text-primary">8-character reference</strong> on
            your booking confirmation screen or confirmation email.
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <Video
            size={16}
            strokeWidth={1.75}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-brand"
          />
          <span>
            Use a modern browser with camera and microphone access. You can check both in the
            pre-join screen before entering.
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <ShieldCheck
            size={16}
            strokeWidth={1.75}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-brand"
          />
          <span>
            Calls are 1:1 with no recording. One-time codes grant temporary room access only.
          </span>
        </li>
      </ul>

      <div className="border-t border-border pt-4 text-xs text-text-secondary">
        Need to reschedule or cancel instead?{' '}
        <Link href="/manage" className="font-semibold text-brand hover:underline">
          Manage your appointment
        </Link>
        .
      </div>
    </aside>
  );
}
