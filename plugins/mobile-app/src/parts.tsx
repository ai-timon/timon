/** The few shapes every section of the tab shares, in the look of the other settings. */
import { createElement, useCallback, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { copyToClipboard, toast } from '@timon/system';
import { Button, Switch } from '@timon/ui';
import { codeOf } from './api.js';
import { drawQr } from './qr-code.js';
import { explain, t } from './strings.js';

export const CARD = 'rounded-md bg-muted/30 px-3 py-2.5';
export const HINT = 'max-w-[65ch] text-[12px] leading-snug text-muted-foreground';
export const ACTION = 'h-7 text-[12px] [@media_(pointer:coarse)]:h-11';
export const FIELD = 'h-8 w-full min-w-0 rounded-md border border-border bg-field-page px-2 text-[12.5px] [@media_(pointer:coarse)]:h-11 [@media_(pointer:coarse)]:text-[16px]';
export const LINK = 'text-foreground underline underline-offset-4';

export function Section({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }): ReactElement {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <h3 id={id} className="text-[13px] font-medium">{title}</h3>
          {hint && <p className={HINT}>{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Something waits for the person (`action`), or stopped (`blocked`). */
export function Notice({ tone, children }: { tone: 'action' | 'blocked'; children: ReactNode }): ReactElement {
  return (
    <div role="alert" className={`space-y-2 rounded-md px-3 py-2.5 text-[12px] leading-snug ${tone === 'blocked' ? 'bg-destructive/10' : 'bg-warning/10'}`}>
      {children}
    </div>
  );
}

/** A setting on one line: its words, what they change, its switch. */
export function SwitchRow({ title, hint, label, checked, disabled, onChange }: {
  title: string; hint?: string; label?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void;
}): ReactElement {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-3">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer leading-snug">
        <span className="block text-[12.5px] font-medium">{title}</span>
        {hint && <span className="block text-[11.5px] text-muted-foreground">{hint}</span>}
      </label>
      <Switch id={id} checked={checked} disabled={disabled ?? false} aria-label={label ?? title} onCheckedChange={onChange} />
    </div>
  );
}

export function QrCard({ link, busy, leave, onLeave, children }: { link: string; busy: boolean; leave: string; onLeave: () => void; children: ReactNode }): ReactElement {
  const { side, path } = drawQr(link);
  // The button that asked for the code is gone: the focus goes to what to do with it, which is then read out.
  const steps = useRef<HTMLDivElement>(null);
  useEffect(() => { steps.current?.focus(); }, []);
  const copy = async (): Promise<void> => { if (await copyToClipboard(link)) toast.success(t('mobileApp.connect.linkCopied')); };
  return (
    <div className="flex flex-col items-start gap-4 sm:flex-row">
      <svg viewBox={`0 0 ${side} ${side}`} role="img" aria-label={t('mobileApp.connect.qrLabel')} shapeRendering="crispEdges" className="size-52 shrink-0 rounded-md">
        {/* Always black on white: a phone's camera reads nothing else reliably. */}
        <rect width={side} height={side} fill="#fff" />
        <path d={path} fill="#000" />
      </svg>
      <div className="min-w-0 flex-1 space-y-3">
        <div ref={steps} tabIndex={-1} className="space-y-3 outline-none">{children}</div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" className={ACTION} onClick={() => void copy()}>{t('mobileApp.connect.copyLink')}</Button>
          <Button type="button" size="sm" variant="ghost" className={ACTION} disabled={busy} onClick={onLeave}>{leave}</Button>
        </div>
      </div>
    </div>
  );
}

export type Act = (run: () => Promise<unknown>) => Promise<void>;

/** One action at a time: busy while it runs, the reason of a refusal in words, then the page is read again. */
export function useAct(after: () => Promise<unknown>): { busy: boolean; act: Act } {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const act = useCallback<Act>(async (run) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await run();
    } catch (error) {
      toast.error(explain(codeOf(error)));
    } finally {
      await after();
      running.current = false;
      setBusy(false);
    }
  }, [after]);
  return { busy, act };
}
