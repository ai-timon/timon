import { textWithQuotes, type ComposerQuote } from '@/lib/composer-draft';
import { attachmentsForTurn, type PendingAttachment } from '@/lib/pending-attachments';

/**
 * What the draft becomes when sent. `send` and the review dialog both call it,
 * so the preview cannot drift from what actually leaves.
 */
export function draftTurn(draft: string, quotes: readonly ComposerQuote[], boxed: readonly PendingAttachment[]) {
  return attachmentsForTurn(textWithQuotes(draft, quotes).trim(), boxed);
}
