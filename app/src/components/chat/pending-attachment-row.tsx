'use client';

/**
 * The attachments another surface deposited for this conversation (TODO
 * #468): the browser panel, an image annotator. They sit above the field
 * like the user's own, and each one can be taken back before the send.
 */

import { FileText, X } from 'lucide-react';

import { IconButton } from '@/components/kit/actions';
import { fmtAttachmentSize } from '@/lib/attachments';
import { t as i18n } from '@/lib/i18n';
import {
  attachmentPreviewUrl,
  removePendingAttachments,
  type PendingAttachment,
} from '@/lib/pending-attachments';

export function PendingAttachmentRow({
  box,
  items,
}: {
  box: string;
  items: readonly PendingAttachment[];
}) {
  if (items.length === 0) return null;
  return (
    <div className="mx-1.5 mb-1.5 flex flex-wrap gap-1.5" data-pending-attachments={box}>
      {items.map((item) => (
        <div
          key={item.id}
          data-pending-attachment={item.id}
          className="flex min-w-0 max-w-[260px] items-center gap-2 rounded-kit-item bg-kit-surface-4 p-1"
          title={item.source ? `${item.label} · ${item.source}` : item.label}
        >
          {item.kind === 'image' ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={attachmentPreviewUrl(item)}
              alt={i18n('chatPage.pendingImageAlt')}
              className="size-9 shrink-0 rounded-kit-inline object-cover"
            />
          ) : (
            <span className="grid size-9 shrink-0 place-items-center">
              <FileText className="size-kit-icon-size text-kit-muted-foreground" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-kit-ui text-kit-foreground">{item.label}</div>
            <div className="truncate text-kit-small tabular-nums text-kit-muted-foreground">
              {item.kind === 'image' && item.notes
                ? i18n('chatMedia.annotate.count', { count: item.notes.count })
                : fmtAttachmentSize(item.size)}
            </div>
          </div>
          <IconButton
            icon={<X />}
            size="sm"
            aria-label={i18n('chatPage.removeAttachment')}
            onClick={() => removePendingAttachments(box, [item.id])}
          />
        </div>
      ))}
    </div>
  );
}
