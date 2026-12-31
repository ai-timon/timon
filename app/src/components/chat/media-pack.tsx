'use client';

/**
 * Several media an agent showed in a row, as one pack browsed in place: the
 * current one in front, the next ones showing on its right. The frame keeps
 * one size whatever it holds, so the conversation never moves under the reader.
 */

import React, { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactElement, type RefObject } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, Maximize2 } from 'lucide-react';

import { IconButton } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { chatMediaUrl, mediaIsServed, mediaName, mediaProvenance, type ChatMediaBlock } from '@/lib/chat-media';
import { t } from '@/lib/i18n';
import { UnplayableVideo } from './media-viewer';
import { useMediaSwipe } from './use-media-swipe';

type Failure = 'failed' | 'unplayable';

/** What the person was doing on the lone card a pack replaces. */
export type CardLeft = {
  focused: boolean;
  video: Pick<HTMLVideoElement, 'currentTime' | 'volume' | 'muted' | 'playbackRate' | 'paused'> & { focused: boolean } | null;
};

export function ChatMediaPack({ items, index, onIndex, onEnlarge, enlargeButton, left, missionId, className }: {
  items: readonly ChatMediaBlock[];
  index: number;
  onIndex: (index: number) => void;
  onEnlarge: () => void;
  enlargeButton: RefObject<HTMLButtonElement | null>;
  /** Filled by the card this pack replaces, if there was one. */
  left: RefObject<CardLeft | null>;
  missionId: string;
  className?: string;
}): ReactElement | null {
  const [failures, setFailures] = useState<Readonly<Record<number, Failure | undefined>>>({});
  const stage = useRef<HTMLDivElement>(null);
  const swiped = useRef(false);

  useLayoutEffect(() => {
    const card = left.current;
    left.current = null;
    if (card?.focused) enlargeButton.current?.focus({ preventScroll: true });
    const video = card?.video && stage.current?.querySelector('video');
    if (!video) return;
    const { paused, focused, ...state } = card.video!;
    Object.assign(video, state);
    // Its keys keep working: Space would press the button instead of pausing.
    if (focused) video.focus({ preventScroll: true });
    // Refused by a browser that wants a click for every player: it waits at the right place.
    if (!paused) video.play().catch(() => {});
  }, [left, enlargeButton]);

  const swipe = useMediaSwipe(index, items.length, (step) => goTo(index + step));

  const block = items[index];
  if (!block) return null;
  const name = mediaName(block);
  const position = t('chatMedia.position', { index: index + 1, total: items.length });

  const goTo = (next: number) => {
    if (!items[next]) return;
    // What had the focus in the frame leaves with its image: the keys would stop working.
    if (stage.current?.contains(document.activeElement)) enlargeButton.current?.focus({ preventScroll: true });
    onIndex(next);
  };
  const enlarge = () => {
    // Closing the viewer gives the focus back to what had it, and this button outlives any change of image.
    enlargeButton.current?.focus({ preventScroll: true });
    stage.current?.querySelectorAll('video').forEach((video) => video.pause());
    // A file that failed gets another chance, as it does in the viewer.
    setFailures((known) => ({ ...known, [index]: undefined }));
    onEnlarge();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    // A video keeps its own keys.
    if ((event.target as Element).closest('video')) return;
    event.preventDefault();
    goTo(index + (event.key === 'ArrowLeft' ? -1 : 1));
  };
  const onPointerDown = (event: PointerEvent) => {
    swiped.current = false;
    swipe.start(event, !(event.target as Element).closest('video, a'));
  };
  const onPointerEnd = (event: PointerEvent) => {
    swiped.current = swipe.end(event);
  };
  const onClick = (event: MouseEvent) => {
    if (!swiped.current && !(event.target as Element).closest('video, a')) enlarge();
  };

  return (
    <div role="group" aria-label={t('chatMedia.pack')} data-media-pack="" className={cn('my-2 w-full max-w-[520px] rounded-kit-card bg-kit-surface-sunken p-2 text-kit-foreground', className)} onKeyDown={onKeyDown}>
      <div
        ref={stage}
        // `pan-y`: the page scrolls under a vertical move, and a sideways one never turns the page of a phone.
        className="relative isolate mr-6 aspect-[16/10] cursor-zoom-in touch-pan-y select-none"
        onPointerDown={onPointerDown}
        onPointerMove={swipe.move}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClick={onClick}
      >
        {items.map((item, i) => Math.abs(i - index) <= 1 && (
          <Card
            key={i}
            block={item}
            missionId={missionId}
            offset={i - index}
            pull={i === index ? swipe.pull : null}
            failure={failures[i]}
            onFail={(failure) => setFailures((known) => ({ ...known, [i]: failure }))}
          />
        ))}
        {/* The third of the pack only shows its edge: nothing to load for it. */}
        {index + 2 < items.length && (
          <span aria-hidden="true" className="absolute inset-0 z-0 origin-right translate-x-6 scale-[.88] rounded-kit-card bg-kit-control-off opacity-40" />
        )}
      </div>
      <div className="mr-6 flex flex-wrap items-center gap-x-2 pt-1">
        {/* Two lines kept for every item, or a longer caption would move the thread; above the buttons only where they leave it next to nothing. */}
        <div className="flex h-10 min-w-0 flex-[1_1_6rem] flex-col justify-center" title={name}>
          <span className={cn('text-kit-ui font-semibold [overflow-wrap:anywhere]', block.source === 'url' && block.caption ? 'truncate' : 'line-clamp-2')}>{name}</span>
          {block.source === 'url' && block.caption && (
            <span className="truncate text-kit-small text-kit-muted-foreground">{mediaProvenance(block)}</span>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center">
          {/* As wide as the longest one: "10 of 12" would otherwise wrap a bar that "9 of 12" does not. */}
          <span className="mr-1 grid whitespace-nowrap text-right text-kit-small tabular-nums text-kit-muted-foreground">
            <span className="col-start-1 row-start-1">{position}</span>
            <span aria-hidden="true" className="invisible col-start-1 row-start-1">{t('chatMedia.position', { index: items.length, total: items.length })}</span>
          </span>
          <IconButton ref={enlargeButton} aria-label={t('chatMedia.enlarge')} icon={<Maximize2 />} onClick={enlarge} />
          {/* `aria-disabled`: a button that disables itself would drop the focus, and the arrow keys with it. */}
          <IconButton aria-label={t('chatMedia.previous')} aria-disabled={index === 0 || undefined} icon={<ChevronLeft />} onClick={() => goTo(index - 1)} />
          <IconButton aria-label={t('chatMedia.next')} aria-disabled={index === items.length - 1 || undefined} icon={<ChevronRight />} onClick={() => goTo(index + 1)} />
        </div>
        <p className="sr-only" aria-live="polite">{`${name}, ${position}`}</p>
      </div>
    </div>
  );
}

/** The one before has slid out, the current one is in front, the next one shows its edge. */
const POSE: Readonly<Record<number, string>> = {
  [-1]: 'z-30 -translate-x-6 opacity-0',
  0: 'z-20',
  1: 'z-10 translate-x-3 scale-[.94]',
};

function Card({ block, missionId, offset, pull, failure, onFail }: {
  block: ChatMediaBlock;
  missionId: string;
  offset: number;
  pull: number | null;
  failure: Failure | undefined;
  onFail: (failure: Failure) => void;
}) {
  const current = offset === 0;
  const src = chatMediaUrl(missionId, block.file);
  const video = useRef<HTMLVideoElement>(null);
  // A neighbour stays mounted: left playing, it would go on out of sight.
  useEffect(() => {
    if (!current) video.current?.pause();
  }, [current]);
  return (
    <div
      inert={!current}
      className={cn(
        'absolute inset-0 flex origin-right items-center justify-center overflow-hidden rounded-kit-card bg-kit-surface-0 dark:bg-kit-surface-2',
        pull === null && 'duration-kit-base ease-kit-out motion-safe:transition-[transform,opacity]',
        POSE[offset],
      )}
      style={pull === null ? undefined : { transform: `translateX(${pull}px)` }}
    >
      {failure === 'unplayable' ? <UnplayableVideo block={block} missionId={missionId} />
        : failure ? (
          <div className="flex flex-col items-center gap-2 p-4 text-center text-kit-small text-kit-muted-foreground">
            <ImageOff aria-hidden="true" strokeWidth={1.75} className="size-5" />
            <span>{t('chatMedia.loadFailed')}</span>
          </div>
        ) : block.kind === 'video' ? (
          <video
            ref={video}
            src={src}
            controls={current}
            preload="metadata"
            playsInline
            onError={() => { void mediaIsServed(src).then((served) => onFail(served ? 'unplayable' : 'failed')); }}
            className="h-full w-full cursor-auto object-contain"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={mediaName(block)}
            draggable={false}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => onFail('failed')}
            className="max-h-full max-w-full object-contain"
          />
        )}
      {/* Two white images would read as one: the one behind is dimmed. */}
      <span aria-hidden="true" className={cn('pointer-events-none absolute inset-0 bg-kit-scrim duration-kit-base motion-safe:transition-opacity', offset === 1 ? 'opacity-60' : 'opacity-0')} />
    </div>
  );
}
