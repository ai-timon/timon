'use client';

/** The small picture of a media, the same wherever several are listed. */

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { ImageOff, Play } from 'lucide-react';

import { cn } from '@/components/kit/cn';
import { watchOnScreen } from '@/components/mascot/use-on-screen';
import type { ChatMediaKind } from '@/lib/chat-media';

export function MediaThumbnail({ src, kind, className, children }: {
  src: string;
  kind: ChatMediaKind;
  className?: string;
  /** Laid over the picture. */
  children?: ReactNode;
}): ReactElement {
  const box = useRef<HTMLSpanElement>(null);
  // There is no smaller file to ask for: a long list loads what its strip
  // shows, where `loading="lazy"` would fetch far past both ends.
  const [seen, setSeen] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (seen || !box.current) return undefined;
    const stop = watchOnScreen(box.current, (visible) => { if (visible) setSeen(true); });
    if (!stop) setSeen(true);
    return () => stop?.();
  }, [seen]);
  return (
    <span ref={box} className={cn('flex h-10 w-14 items-center justify-center overflow-hidden rounded-kit-inline bg-kit-surface-2 text-kit-foreground', className)}>
      {kind === 'video' ? <Play aria-hidden="true" className="size-kit-icon-size" />
        : failed ? <ImageOff aria-hidden="true" className="size-kit-icon-size" />
        : seen && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" draggable={false} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="h-full w-full object-cover" />
        )}
      {children}
    </span>
  );
}
