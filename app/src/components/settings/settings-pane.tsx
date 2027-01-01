'use client';

/** What the technical panes of Settings share: their waiting state, their refusals, their sub-pages. */
import { useLayoutEffect, type ReactElement, type ReactNode } from 'react';
import { PageHeader } from '@/components/kit/settings/page-header';
import { Skeleton } from '@/components/kit/display/skeleton';
import { StatusDot, type Status } from '@/components/kit/display/status-dot';
import { t } from '@/lib/i18n';
import { useSettingsSubpage } from './settings-subpage';

/** The rows of a pane that is being read, at the height they will take. */
export function PaneSkeleton({ rows = 3 }: { rows?: number }): ReactElement {
  return (
    <div aria-busy="true" className="flex flex-col gap-1 rounded-kit-card bg-kit-surface-1 p-1">
      <span className="sr-only">{t('common.loading')}</span>
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-14 w-full rounded-kit-item" />)}
    </div>
  );
}

/** Why a pane has nothing to show: refused, unreachable, or nothing there yet. */
export function PaneNote({ children, role }: { children: ReactNode; role?: 'status' | 'alert' }): ReactElement {
  return <p role={role} className="m-0 rounded-kit-card bg-kit-surface-1 px-5 py-4 text-kit-ui text-kit-muted-foreground">{children}</p>;
}

/** A state and its words, as the description or the value of a row: it may run over several lines. */
export function RowStatus({ state, children, ...data }: {
  state: Status;
  children: string;
  [data: `data-${string}`]: string | undefined;
}): ReactElement {
  return <StatusDot {...data} state={state} label={children} className="whitespace-normal font-[450] [&>span:first-child]:self-start [&>span:first-child]:mt-1.5" />;
}

/** A link in the words of a pane. */
export const PANE_LINK = 'font-semibold text-kit-primary-text underline-offset-[3px] kit-hover:underline';

/** What failed and what to do about it, under the step that failed. */
export function PaneFailure({ children }: { children: ReactNode }): ReactElement {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 rounded-kit-item bg-[color:color-mix(in_srgb,var(--kit-destructive)_var(--kit-status-tint),transparent)] px-3 py-2.5 text-kit-small text-kit-foreground [&>p]:m-0">
      {children}
    </div>
  );
}

/**
 * A page inside a pane. The Settings window shows its name and its way back in
 * the header it already has; anywhere else the page paints them itself.
 */
export function SettingsSubpageView({ title, parent, onBack, children }: {
  title: string;
  parent: string;
  onBack: () => void;
  children: ReactNode;
}): ReactElement {
  const named = useSettingsSubpage({ title, parent, onBack });
  // The row that opened the page takes the focus back, when the page only hid it.
  useLayoutEffect(() => {
    const opener = document.activeElement;
    return () => queueMicrotask(() => {
      const lost = !document.activeElement || document.activeElement === document.body;
      if (lost && opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    });
  }, []);
  return (
    <div className="flex min-w-0 flex-col gap-5">
      {!named && <PageHeader title={title} parent={parent} onBack={onBack} />}
      {children}
    </div>
  );
}
