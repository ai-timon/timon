'use client';

import { createContext, useContext, type ReactElement } from 'react';
import { MessageSquareReply } from 'lucide-react';

import { Button } from '@/components/kit/actions';
import { t } from '@/lib/i18n';

/** Goes back to the message of an item, by its position in the list on screen. Nothing outside the gallery: the thread is already there. */
const ShowInChatContext = createContext<((index: number) => void) | null>(null);
export const ShowInChatProvider = ShowInChatContext.Provider;

/** In the bar of an image or a document opened from the gallery. A phone has no room for the words: the picto alone, named all the same. */
export function ShowInChatButton({ index = 0 }: { index?: number }): ReactElement | null {
  const show = useContext(ShowInChatContext);
  if (!show) return null;
  return (
    <Button size="sm" icon={<MessageSquareReply />} onClick={() => show(index)}
      className="max-sm:size-kit-touch-target max-sm:[--kit-fill:transparent] max-sm:p-0 max-sm:[&_svg]:size-kit-icon-size">
      <span className="max-sm:sr-only">{t('gallery.showInChat')}</span>
    </Button>
  );
}
