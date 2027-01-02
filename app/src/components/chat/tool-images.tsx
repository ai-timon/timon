'use client';

/**
 * The images an agent opened while it worked, as small piles: on a line under
 * its words, those it viewed and those it created; once the turn is over, those
 * it viewed are under the calls that opened them. A pile is not the pack of the
 * images it shows (`media-pack.tsx`), browsed in place: it says how many there
 * are, and opens the same viewer.
 */

import React, { createContext, useContext, useRef, useState, type MouseEvent, type ReactElement, type ReactNode } from 'react';

import { Button } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { Count } from '@/components/kit/display';
import { KIT_FOCUS_INSET } from '@/components/kit/states';
import { chatMediaUrl, type ChatMediaBlock } from '@/lib/chat-media';
import { t } from '@/lib/i18n';
import { toolImageBlock, toolImageFile, type ToolImage, type TurnImages } from '@/lib/tool-images';
import { useLiveGoogleItems } from './google-content-block';
import { useFocusClass } from './media-block';
import { MediaThumbnail } from './media-thumbnail';
import { ChatMediaViewer } from './media-viewer';

type Opened = { items: readonly ChatMediaBlock[]; start: number; missionId: string };

const OpenContext = createContext<(opened: Opened, pile: HTMLElement) => void>(() => {});

/**
 * Holds the viewer for the whole thread: a pile moves to the next bubble, or
 * folds with the calls, while the person is looking at its images.
 */
export function ToolImageViewer({ children }: { children: ReactNode }): ReactElement {
  const [opened, setOpened] = useState<Opened | null>(null);
  const [open, setOpen] = useState(false);
  const thread = useRef<HTMLElement | null>(null);
  const focusClass = useFocusClass();
  const [show] = useState(() => (next: Opened, pile: HTMLElement) => {
    thread.current = pile.closest('[data-chat-thread]');
    setOpened(next);
    setOpen(true);
  });
  /**
   * The pile that opened it may be gone since, and the focus with it: the last
   * one of the thread is the nearest, or the call it is folded in, or the thread.
   */
  const onClosed = () => {
    const scroller = thread.current;
    if (!scroller || document.activeElement !== document.body) return;
    const pile = Array.from(scroller.querySelectorAll<HTMLElement>('[data-image-pile]')).pop();
    const call = pile?.closest('details:not([open])')?.querySelector('summary');
    (call ?? pile)?.focus({ preventScroll: true });
    if (document.activeElement !== document.body) return;
    scroller.tabIndex = -1;
    scroller.focus({ preventScroll: true });
  };
  return (
    <OpenContext.Provider value={show}>
      {children}
      {opened && <ChatMediaViewer {...opened} open={open} onClose={() => setOpen(false)} onClosed={onClosed} className={focusClass} />}
    </OpenContext.Provider>
  );
}

/** One height per pile, whatever it holds: another image never moves what is around it. Too narrow for two, they go one under the other. */
export function ToolImageLine({ images, agent, missionId }: { images: TurnImages; agent: string; missionId: string }): ReactElement | null {
  const viewed = useLiveGoogleItems(images.viewed);
  const created = useLiveGoogleItems(images.created);
  if (!viewed.length && !created.length) return null;
  return (
    <div role="group" aria-label={t('chatMedia.workImages')} data-image-line={[...viewed, ...created].map(toolImageFile).join(' ')} className="mt-2 flex flex-wrap gap-x-2 sm:gap-x-4">
      <ToolImagePile images={viewed} agent={agent} missionId={missionId} />
      <ToolImagePile images={created} agent={agent} missionId={missionId} />
    </div>
  );
}

/** From the front to the back: the last image, then the edges of the two before it, dimmed or images alike would read as one. */
const POSE = [
  { place: 'z-20', shade: null },
  { place: 'z-10 translate-x-2 rotate-3', shade: 'opacity-50' },
  { place: 'translate-x-4 rotate-6', shade: 'opacity-80' },
] as const;
/** The room of the edges, by how many there are. */
const EDGES = ['', 'pr-2', 'pr-4'] as const;

/**
 * Images of one kind, the last one in front. `among`: the list the viewer
 * browses, when it is longer than the pile.
 */
export function ToolImagePile({ images, among = images, agent, missionId, className }: {
  images: readonly ToolImage[];
  among?: readonly ToolImage[];
  agent: string;
  missionId: string;
  className?: string;
}): ReactElement | null {
  const open = useContext(OpenContext);
  const live = useLiveGoogleItems(images);
  const list = useLiveGoogleItems(among);
  const focusClass = useFocusClass();
  const top = live.slice(-POSE.length).reverse();
  const front = top[0];
  if (!front) return null;

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    // Safari does not focus a clicked button, and closing gives the focus back to what had it.
    event.currentTarget.focus({ preventScroll: true });
    open({ items: list.map((image) => toolImageBlock(image, agent)), start: list.indexOf(front), missionId }, event.currentTarget);
  };
  const pictures = (
    <span className={cn('relative isolate box-content h-10 w-14', EDGES[top.length - 1])}>
      {top.map((image, depth) => {
        const { file, kind } = toolImageBlock(image, agent);
        const { place, shade } = POSE[depth]!;
        return (
          <MediaThumbnail key={file} src={chatMediaUrl(missionId, file)} kind={kind} className={cn('absolute left-0 top-0 duration-kit-base ease-kit-out motion-safe:transition-transform', place)}>
            {shade && <span className={cn('absolute inset-0 bg-kit-scrim', shade)} />}
          </MediaThumbnail>
        );
      })}
    </span>
  );

  return (
    // The picture lines up with the text: a bubble has only 4 px on its side on a phone.
    <div data-image-line={live.map(toolImageFile).join(' ')} className={cn('-ml-1 min-w-0 sm:-ml-2', focusClass, className)}>
      <Button
        variant="ghost"
        icon={pictures}
        data-image-pile={front.created ? 'created' : 'viewed'}
        aria-haspopup="dialog"
        onClick={onClick}
        className={cn('h-12 rounded-kit-card px-1 tabular-nums sm:px-2', KIT_FOCUS_INSET)}
      >
        <Count value={live.length} /> {t(front.created ? 'chatMedia.createdCount' : 'chatMedia.viewedCount', { count: live.length })}
      </Button>
    </div>
  );
}
