'use client';

import type { ReactElement, ReactNode } from 'react';
import { statusTone, type ProviderStatus, type StatusTone } from '@/lib/provider-overview';
import { t } from '@/lib/i18n';
import { cn } from '@/components/kit/cn';

/** The one family of pastilles: green ready, yellow action needed, red blocked, grey switched off. */
const DOT: Readonly<Record<StatusTone, string>> = {
  ready: 'bg-kit-state-done',
  action: 'bg-kit-state-waiting',
  blocked: 'bg-kit-state-blocked',
  off: 'bg-kit-state-idle',
};

/** The pastille alone, for a section's own state line (a token stored, missing, unreadable). */
export function ToneDot({ tone }: { tone: StatusTone }): ReactElement {
  return <span aria-hidden data-tone={tone} className={cn('inline-block size-kit-dot-size shrink-0 rounded-full', DOT[tone])} />;
}

/** A pastille and its words: every state a provider page shows reads the same way. */
export function TonePill({ tone, children, className, ...data }: {
  tone: StatusTone;
  children: ReactNode;
  className?: string;
  [data: `data-${string}`]: string;
}): ReactElement {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2 text-kit-small text-kit-muted-foreground', className)} data-tone={tone} {...data}>
      <ToneDot tone={tone} />
      <span className="line-clamp-2 [overflow-wrap:anywhere]">{children}</span>
    </span>
  );
}

/** A provider's status line: its pastille and its words, the same on the list and on its page. */
export function ProviderStatusPill({ status, className }: { status: ProviderStatus; className?: string }): ReactElement {
  return (
    <TonePill tone={statusTone(status)} className={className} data-provider-status={status}>
      {t(`providerStatus.${status}`)}
    </TonePill>
  );
}
