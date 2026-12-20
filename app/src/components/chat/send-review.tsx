'use client';

/**
 * "Review before sending": a larger, resizable editor of the draft beside what
 * will leave. It shows the person's own content only, never the agent's
 * instructions. Cancel drops the edits, Keep stores them in the draft, Send
 * sends; nothing is ever sent on its own.
 */

import { useState } from 'react';
import { Eye } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { popupStyle, usePreferences } from '@/lib/audio/preferences';
import type { ComposerQuote } from '@/lib/composer-draft';
import { t } from '@/lib/i18n';
import type { PendingAttachment } from '@/lib/pending-attachments';
import { draftTurn } from '@/lib/send-preview';

export type SendReviewProps = {
  draft: string;
  quotes: readonly ComposerQuote[];
  boxed: readonly PendingAttachment[];
  /** Names of the images and files that leave with the message. */
  attachments: readonly string[];
  canSend: boolean;
  onKeep: (draft: string) => void;
  onSend: (draft: string) => void;
};

export function SendReview({ draft, quotes, boxed, attachments, canSend, onKeep, onSend }: SendReviewProps) {
  const [edited, setEdited] = useState<string | null>(null);
  const preferences = usePreferences();
  const value = edited ?? draft;
  const turn = draftTurn(value, quotes, boxed);
  const close = () => setEdited(null);
  return (
    <Dialog open={edited !== null} onOpenChange={(open) => setEdited(open ? draft : null)}>
      <DialogTrigger asChild>
        <button
          type="button"
          data-send-review-trigger=""
          className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
          title={t('audioPanel.review.open')}
          aria-label={t('audioPanel.review.open')}
        >
          <Eye className="size-4" />
        </button>
      </DialogTrigger>
      <DialogContent className="block overflow-y-auto p-4" style={popupStyle(preferences)}>
        <DialogTitle className="text-[1.15em]">{t('audioPanel.review.title')}</DialogTitle>
        <DialogDescription className="mt-1 text-muted-foreground">{t('audioPanel.review.scope')}</DialogDescription>
        <label className="mt-3 block">
          <span className="font-semibold">{t('audioPanel.review.draft')}</span>
          <textarea
            data-review-draft=""
            rows={6}
            className="mt-1 w-full resize-y rounded-md border border-border bg-background p-2 outline-none focus-visible:border-primary"
            value={value}
            onChange={(event) => setEdited(event.target.value)}
          />
        </label>
        <p className="mt-3 font-semibold">{t('audioPanel.review.outgoing')}</p>
        <div data-review-outgoing="" className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-foreground/[0.05] p-2">
          {turn.text || <span className="text-muted-foreground">{t('audioPanel.review.noText')}</span>}
        </div>
        {attachments.length > 0 && (
          <p className="mt-2 break-words text-muted-foreground">{t('audioPanel.review.attachments', { names: attachments.join(', ') })}</p>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" size="sm" data-review-cancel="" onClick={close}>{t('audioPanel.review.cancel')}</Button>
          <Button variant="outline" size="sm" data-review-keep="" onClick={() => { onKeep(value); close(); }}>{t('audioPanel.review.keep')}</Button>
          <Button
            size="sm"
            data-review-send=""
            disabled={!canSend || (!turn.text && attachments.length === 0)}
            onClick={() => { onSend(value); close(); }}
          >
            {t('audioPanel.review.send')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
