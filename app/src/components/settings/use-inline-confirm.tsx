'use client';

/**
 * "Are you sure?" inside Settings: asked on the row it is about, never in a
 * second window over the first. Same request as `confirmAction()`, so a caller
 * moves from one to the other without touching its words; only the place where
 * the question shows is added.
 *
 * A plugin that took `confirm.dialog` still paints every confirmation of the
 * interface, these included.
 */
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { confirmAction, type ConfirmRequest } from '@/components/confirm-dialog/confirm-dialog-context';
import { InlineConfirm } from '@/components/kit/settings/inline-confirm';
import { t } from '@/lib/i18n';
import { CONFIRM_DIALOG_SLOT, slotEntries } from '@/lib/plugin-host/slots';

type Question = { at: string; request: ConfirmRequest; answer: (yes: boolean) => void };

/** The questions on screen, last asked last: Escape answers no to that one. */
const open: Question[] = [];

/** Answers no to the last question asked; `false` when there is none. */
export function cancelInlineConfirm(): boolean {
  const last = open.at(-1);
  last?.answer(false);
  return last !== undefined;
}

export function useInlineConfirm(): {
  /** `at` names the place the question shows, for a list whose rows each have one. */
  ask: (request: ConfirmRequest, at?: string) => Promise<boolean>;
  /** The question asked at this place, or nothing. */
  question: (at?: string) => ReactElement | null;
} {
  const [asked, setAsked] = useState<Question | null>(null);
  const current = useRef<Question | null>(null);

  const ask = useCallback((request: ConfirmRequest, at = ''): Promise<boolean> => {
    // The product's own dialog holds the slot too, as its `fallback`.
    if (slotEntries(CONFIRM_DIALOG_SLOT).some((entry) => !entry.official && !entry.fallback)) return confirmAction(request);
    // One question at a time: another asked meanwhile replaces it.
    current.current?.answer(false);
    return new Promise((resolve) => {
      const question: Question = {
        at,
        request,
        answer: (yes) => {
          if (current.current !== question) return;
          current.current = null;
          open.splice(open.indexOf(question), 1);
          setAsked(null);
          resolve(yes);
        },
      };
      current.current = question;
      open.push(question);
      setAsked(question);
    });
  }, []);
  useEffect(() => () => { current.current?.answer(false); }, []);

  const question = (at = ''): ReactElement | null => (asked?.at === at ? (
    <InlineConfirm
      message={[asked.request.title, asked.request.description].filter(Boolean).join(' ')}
      confirmLabel={asked.request.confirmLabel ?? t('confirmDialog.confirm')}
      variant={asked.request.destructive ? 'danger' : 'primary'}
      onConfirm={() => asked.answer(true)}
      onCancel={() => asked.answer(false)}
    />
  ) : null);
  return { ask, question };
}
