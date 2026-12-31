'use client';

/**
 * The enlarged view of the media an agent showed: one item or a list, the
 * whole window. At the fitted size the arrows and a swipe change the item;
 * past it they move the image instead. The arithmetic of the gestures is in
 * `lib/media-viewer.ts`.
 */

import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactElement, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Download, ImageOff, Maximize, Play, ZoomIn, ZoomOut } from 'lucide-react';

import { buttonClass, IconButton, type IconButtonProps } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { Skeleton, StatePanel } from '@/components/kit/display';
import { Tooltip } from '@/components/kit/overlays';
import { CloseButton } from '@/components/kit/overlays/dialog-close';
import { Layer } from '@/components/kit/overlays/dialog-layer';
import { KIT_FILL, KIT_FOCUS_INSET } from '@/components/kit/states';
import { watchOnScreen } from '@/components/mascot/use-on-screen';
import { chatMediaDownloadUrl, chatMediaUrl, mediaIsServed, mediaName, mediaProvenance, type ChatMediaBlock } from '@/lib/chat-media';
import { t } from '@/lib/i18n';
import { formatPercent } from '@/lib/intl';
import {
  FITTED, PAN_STEP, ZOOM_DOUBLE, ZOOM_MAX, ZOOM_STEP,
  panBy, pinchView, settlePinch, swipeOffset, swipeStep, wheelZoom, zoomTo,
  type Frame, type Point, type View,
} from '@/lib/media-viewer';

type MediaList = {
  items: readonly ChatMediaBlock[];
  /** Position in `items` of the first one shown. */
  start?: number;
  /** The person went to another one. */
  onMove?: (index: number) => void;
  missionId: string;
};

type Gesture =
  | { type: 'pan'; start: Point; from: View }
  | { type: 'swipe'; start: Point; time: number }
  | { type: 'pinch'; start: [Point, Point]; from: View };

/** `unplayable`: the file is there, in a format this browser does not read. */
type Load = 'ready' | 'failed' | 'unplayable';

const PAN_KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
};

/**
 * The library's bare layer rather than its `Dialog` or `Sheet`: those hold a
 * form with its actions, or stop short of the top of the window.
 */
export function ChatMediaViewer({ open, onClose, ...list }: MediaList & { open: boolean; onClose: () => void }): ReactElement {
  const titleId = useId();
  return (
    <Layer
      open={open}
      onOpenChange={(next) => { if (!next) onClose(); }}
      aria-labelledby={titleId}
      initialFocus="[data-media-stage]"
      // Below the window's own buttons in the desktop app.
      placement="pt-[var(--timon-window-band-h,0px)]"
      size="h-full w-full"
      animation="data-[state=open]:animate-in data-[state=closed]:animate-out fade-in fade-out motion-safe:zoom-in-[.98] duration-kit-fast motion-safe:data-[state=open]:duration-kit-base ease-kit-out"
      className="bg-kit-surface-0 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-none"
    >
      {/* Mounted at each opening: it starts at the fitted size, and a file that failed gets another chance. */}
      <Viewer {...list} titleId={titleId} onClose={onClose} />
    </Layer>
  );
}

function Viewer({ items, start = 0, onMove, missionId, titleId, onClose }: MediaList & { titleId: string; onClose: () => void }) {
  const [index, setIndex] = useState(start);
  const [view, setView] = useState<View>(FITTED);
  /** How far a swiping finger pulls the images, null when none does. */
  const [pull, setPull] = useState<number | null>(null);
  /** Going further than a neighbour does not slide past everything between. */
  const [jumped, setJumped] = useState(false);
  const [loads, setLoads] = useState<Readonly<Record<number, Load | undefined>>>({});
  const stage = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);
  /** The view as last asked for: several moves may land between two renders. */
  const latest = useRef<View>(FITTED);
  const fingers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const movedAt = useRef(-Infinity);

  const block = items[index];
  const many = items.length > 1;
  const failed = loads[index] === 'failed';
  const canZoom = block?.kind === 'image' && loads[index] === 'ready';
  const zoomed = view.zoom > 1;

  const show = (next: View) => {
    latest.current = next;
    setView(next);
  };
  const frame = (): Frame => ({
    image: { width: image.current?.offsetWidth ?? 0, height: image.current?.offsetHeight ?? 0 },
    stage: { width: stage.current?.clientWidth ?? 0, height: stage.current?.clientHeight ?? 0 },
  });
  const zoomBy = (factor: number) => {
    if (canZoom) show(zoomTo(latest.current, latest.current.zoom * factor, frame()));
  };
  const goTo = (next: number) => {
    if (next === index || !items[next]) return;
    gesture.current = null;
    movedAt.current = performance.now();
    setPull(null);
    setJumped(Math.abs(next - index) > 1);
    setIndex(next);
    onMove?.(next);
    show(FITTED);
  };
  const pointAt = (event: { clientX: number; clientY: number }): Point => {
    const box = stage.current?.getBoundingClientRect();
    return box
      ? { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 }
      : { x: 0, y: 0 };
  };

  // React listens to the wheel passively, where the page's own zoom cannot be
  // held back. Read through a ref: bound once.
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    if (!canZoom) return;
    const zoom = wheelZoom(latest.current.zoom, event.deltaY, event.deltaMode, event.ctrlKey);
    show(zoomTo(latest.current, zoom, frame(), pointAt(event)));
  };
  const wheel = useRef(onWheel);
  wheel.current = onWheel;
  useEffect(() => {
    const node = stage.current;
    const listen = (event: WheelEvent) => wheel.current(event);
    node?.addEventListener('wheel', listen, { passive: false });
    return () => node?.removeEventListener('wheel', listen);
  }, []);

  // The fitted size follows the window: a resize or a turned phone starts over.
  useEffect(() => {
    const reset = () => {
      latest.current = FITTED;
      setView(FITTED);
    };
    window.addEventListener('resize', reset);
    return () => window.removeEventListener('resize', reset);
  }, []);

  // A focused control that goes away (Retry, Download, an arrow at the end) would take the keys with it.
  useEffect(() => {
    const active = document.activeElement;
    if (active === document.body || active?.getAttribute('aria-disabled') === 'true') stage.current?.focus({ preventScroll: true });
  }, [index, loads]);

  /** Reads the gesture the fingers on the stage now make. */
  const begin = (swipes: boolean) => {
    const [first, second, third] = [...fingers.current.values()];
    const from = latest.current;
    setPull(null);
    gesture.current = null;
    if (!first || third) return;
    if (second) {
      if (canZoom) gesture.current = { type: 'pinch', start: [first, second], from };
    } else if (from.zoom > 1) {
      gesture.current = { type: 'pan', start: first, from };
    } else if (swipes && many) {
      gesture.current = { type: 'swipe', start: first, time: performance.now() };
    }
  };
  const onPointerDown = (event: PointerEvent) => {
    // A video keeps its own controls, its timeline above all.
    if (event.button !== 0 || (event.target as Element).closest('video, button, a')) return;
    stage.current?.setPointerCapture?.(event.pointerId);
    fingers.current.set(event.pointerId, pointAt(event));
    begin(event.pointerType !== 'mouse');
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!fingers.current.has(event.pointerId)) return;
    const point = pointAt(event);
    fingers.current.set(event.pointerId, point);
    const now = gesture.current;
    if (now?.type === 'pan') {
      show(panBy(now.from, point.x - now.start.x, point.y - now.start.y, frame()));
    } else if (now?.type === 'swipe') {
      setPull(swipeOffset(point.x - now.start.x, index > 0, index < items.length - 1));
    } else if (now?.type === 'pinch') {
      const [a, b] = [...fingers.current.values()];
      if (a && b) show(pinchView(now.from, now.start, [a, b], frame()));
    }
  };
  const onPointerEnd = (event: PointerEvent) => {
    if (!fingers.current.delete(event.pointerId)) return;
    const done = gesture.current;
    if (done?.type === 'pinch') show(settlePinch(latest.current));
    // The finger left after a pinch moves the image; it never swipes.
    begin(false);
    if (done?.type === 'swipe' && event.type === 'pointerup') {
      const point = pointAt(event);
      goTo(index + swipeStep(point.x - done.start.x, point.y - done.start.y, performance.now() - done.time));
    }
  };
  const onDoubleClick = (event: MouseEvent) => {
    // Clicking fast through the list, the last click lands where the arrow was: not a double click on the image.
    if (canZoom && performance.now() - movedAt.current > 500) show(zoomed ? FITTED : zoomTo(FITTED, ZOOM_DOUBLE, frame(), pointAt(event)));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // Ctrl/Cmd with these keys stays the browser's own page zoom, Alt its history.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const pan = PAN_KEYS[event.key];
    // Once is enough, even with a tooltip open, which would take the first press.
    if (event.key === 'Escape') onClose();
    else if ((event.target as Element).closest('video')) return;
    else if (event.key === '+' || event.key === '=') zoomBy(ZOOM_STEP);
    else if (event.key === '-') zoomBy(1 / ZOOM_STEP);
    else if (event.key === '0') show(FITTED);
    else if (pan && zoomed) show(panBy(latest.current, pan[0] * PAN_STEP, pan[1] * PAN_STEP, frame()));
    else if (event.key === 'ArrowLeft') goTo(index - 1);
    else if (event.key === 'ArrowRight') goTo(index + 1);
    else return;
    event.preventDefault();
  };

  if (!block) return null;
  const name = mediaName(block);
  const position = t('chatMedia.position', { index: index + 1, total: items.length });
  const previous = { name: t('chatMedia.previous'), shortcut: '←', off: index === 0, onClick: () => goTo(index - 1), icon: <ChevronLeft /> };
  const next = { name: t('chatMedia.next'), shortcut: '→', off: index === items.length - 1, onClick: () => goTo(index + 1), icon: <ChevronRight /> };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onKeyDown={onKeyDown}
      // A click leaves the focus on the stage: no tooltip stays behind over the image.
      onMouseDown={(event) => { if ((event.target as Element).closest('button, a')) event.preventDefault(); }}
    >
      <div className="flex shrink-0 items-center gap-1 py-1 pl-4 pr-1 sm:gap-2 sm:py-3 sm:pl-6 sm:pr-4">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="max-h-24 overflow-y-auto text-kit-title [overflow-wrap:anywhere]">{name}</h2>
          {block.caption && <p className="truncate text-kit-small text-kit-muted-foreground">{mediaProvenance(block)}</p>}
        </div>
        {!failed && (
          <Tooltip label={t('chatMedia.download')}>
            <a
              href={chatMediaDownloadUrl(missionId, block.file)}
              download
              referrerPolicy="no-referrer"
              aria-label={t('chatMedia.download')}
              // The size of the cross beside it (`CloseButton`).
              className={buttonClass({ variant: 'ghost', size: 'sm', className: 'w-kit-button-height-sm p-0 kit-coarse:size-kit-touch-target kit-coarse:before:content-none max-sm:size-kit-touch-target' })}
            >
              <Download aria-hidden="true" strokeWidth={1.75} className="size-kit-icon-size-sm max-sm:size-kit-icon-size" />
            </a>
          </Tooltip>
        )}
        <CloseButton onClick={onClose} />
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={stage}
          data-media-stage=""
          role="group"
          aria-label={name}
          tabIndex={0}
          className={cn(
            'absolute inset-0 isolate touch-none select-none overflow-hidden',
            KIT_FOCUS_INSET,
            // The same ring once more, over the image: it would cover the stage's own.
            "focus-visible:after:pointer-events-none focus-visible:after:absolute focus-visible:after:inset-0 focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-kit-ring focus-visible:after:content-['']",
            zoomed && 'cursor-grab active:cursor-grabbing',
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onDoubleClick={onDoubleClick}
        >
          <div
            className={cn('absolute inset-0', pull === null && !jumped && 'duration-kit-base ease-kit-out motion-safe:transition-transform')}
            style={{ transform: `translateX(calc(${index * -100}% + ${pull ?? 0}px))` }}
          >
            {items.map((item, i) => Math.abs(i - index) <= 1 && (
              <Slide
                key={i}
                block={item}
                missionId={missionId}
                offset={i}
                current={i === index}
                roomForArrows={many}
                load={loads[i]}
                onLoad={(result) => setLoads((known) => ({ ...known, [i]: result }))}
                view={i === index ? view : FITTED}
                imageRef={i === index ? image : undefined}
              />
            ))}
          </div>
        </div>
        {many && (
          <>
            <Control {...previous} variant="secondary" size="lg" className={cn(SIDE_CONTROL, 'left-2')} />
            <Control {...next} variant="secondary" size="lg" className={cn(SIDE_CONTROL, 'right-2')} />
          </>
        )}
      </div>

      {(many || block.kind === 'image') && (
        <div className="grid shrink-0 grid-cols-[1fr_auto] items-center gap-x-2 px-2 pb-2 pt-1 text-kit-ui tabular-nums sm:grid-cols-[1fr_minmax(0,auto)_1fr] sm:gap-x-6 sm:px-6 sm:pb-3 sm:pt-2">
          {many && (
            <>
              <div className="flex items-center">
                <Control {...previous} className={cn(PHONE_CONTROL, 'sm:hidden')} />
                <span className="min-w-12 whitespace-nowrap text-center sm:min-w-0">{position}</span>
                <Control {...next} className={cn(PHONE_CONTROL, 'sm:hidden')} />
              </div>
              <p className="sr-only" aria-live="polite">{`${name}, ${position}`}</p>
              <ThumbnailStrip items={items} index={index} missionId={missionId} onPick={goTo} />
            </>
          )}
          <div className={cn('col-start-2 flex items-center justify-self-end sm:col-start-3', block.kind !== 'image' && 'invisible')}>
            <Control name={t('chatMedia.zoomOut')} shortcut="-" off={!zoomed} onClick={() => zoomBy(1 / ZOOM_STEP)} icon={<ZoomOut />} className={PHONE_CONTROL} />
            <output className="min-w-12 text-center max-[379px]:hidden">{formatPercent(view.zoom)}</output>
            <Control name={t('chatMedia.zoomIn')} shortcut="+" off={!canZoom || view.zoom >= ZOOM_MAX} onClick={() => zoomBy(ZOOM_STEP)} icon={<ZoomIn />} className={PHONE_CONTROL} />
            <Control name={t('chatMedia.zoomFit')} shortcut="0" off={!zoomed} onClick={() => show(FITTED)} icon={<Maximize />} className={PHONE_CONTROL} />
          </div>
        </div>
      )}
    </div>
  );
}

const PHONE_CONTROL = 'max-sm:size-kit-touch-target';
/** Over the sides of the image, on an opaque fill, gone at either end; a phone has them under the image instead. */
const SIDE_CONTROL = 'aria-disabled:invisible absolute inset-y-0 my-auto shadow-kit-2 [--kit-fill:var(--kit-surface-3)] max-sm:hidden';

/** `off` rather than `disabled`: a button that disables itself would drop the focus, and the viewer's keys with it. */
function Control({ name, shortcut, off, ...props }: Omit<IconButtonProps, 'aria-label' | 'name'> & { name: string; shortcut: string; off: boolean }) {
  return (
    <IconButton
      {...props}
      aria-label={name}
      aria-disabled={off || undefined}
      tooltip={(trigger, label) => <Tooltip label={label} shortcut={shortcut}>{trigger}</Tooltip>}
    />
  );
}

function Slide({ block, missionId, offset, current, roomForArrows, load, onLoad, view, imageRef }: {
  block: ChatMediaBlock;
  missionId: string;
  offset: number;
  current: boolean;
  roomForArrows: boolean;
  load: Load | undefined;
  onLoad: (result: Load | undefined) => void;
  view: View;
  imageRef: React.Ref<HTMLImageElement> | undefined;
}) {
  const src = chatMediaUrl(missionId, block.file);
  const video = useRef<HTMLVideoElement>(null);
  // A neighbour stays mounted: left playing, it would go on out of sight.
  useEffect(() => {
    if (!current) video.current?.pause();
  }, [current]);

  let content: ReactNode;
  if (load === 'failed') {
    content = (
      <StatePanel
        variant="error"
        title={t('chatMedia.unavailable')}
        cause={t('chatMedia.unavailableCause')}
        description={t('chatMedia.unavailableHint')}
        onRetry={() => onLoad(undefined)}
      />
    );
  } else if (load === 'unplayable') {
    content = <UnplayableVideo block={block} missionId={missionId} />;
  } else if (block.kind === 'video') {
    content = (
      <video ref={video} src={src} controls preload="metadata" playsInline onError={() => { void mediaIsServed(src).then((served) => onLoad(served ? 'unplayable' : 'failed')); }} className="max-h-full max-w-full" />
    );
  } else {
    content = (
      <>
        {!load && (
          <StatePanel variant="loading" label={t('common.loading')} className="absolute inset-0 grid place-items-center p-6">
            <Skeleton variant="block" className="h-full max-h-96 max-w-xl" />
          </StatePanel>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imageRef}
          src={src}
          alt={mediaName(block)}
          draggable={false}
          referrerPolicy="no-referrer"
          onLoad={() => onLoad('ready')}
          onError={() => onLoad('failed')}
          className={cn('max-h-full max-w-full object-contain', !load && 'invisible')}
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
        />
      </>
    );
  }
  return (
    <div
      inert={!current}
      className={cn('absolute inset-y-0 flex w-full items-center justify-center overflow-hidden py-1', roomForArrows && 'sm:px-16')}
      style={{ left: `${offset * 100}%` }}
    >
      {content}
    </div>
  );
}

/** A video in a format this browser does not read: it is not lost, it opens elsewhere. */
export function UnplayableVideo({ block, missionId }: { block: ChatMediaBlock; missionId: string }): ReactElement {
  return (
    <div className="flex max-w-full flex-col items-center gap-1 p-4 text-center text-kit-foreground">
      <span className="text-kit-ui font-semibold">{t('chatMedia.unplayable')}</span>
      <span className="text-balance text-kit-small text-kit-muted-foreground">{t('chatMedia.unplayableHint')}</span>
      <a
        href={chatMediaDownloadUrl(missionId, block.file)}
        download
        referrerPolicy="no-referrer"
        // In a bubble, every link takes the look of a link in a text.
        className={buttonClass({ variant: 'secondary', className: 'mt-2 gap-2 !text-kit-foreground !no-underline' })}
      >
        <Download aria-hidden="true" strokeWidth={1.75} className="size-kit-icon-size" />
        {t('chatMedia.download')}
      </a>
    </div>
  );
}

function ThumbnailStrip({ items, index, missionId, onPick }: {
  items: readonly ChatMediaBlock[];
  index: number;
  missionId: string;
  onPick: (index: number) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  // Not a layout effect: those run before the dialog shows, when nothing has a size.
  useEffect(() => {
    const box = strip.current;
    const current = box?.children[index];
    if (box && current instanceof HTMLElement) box.scrollLeft = current.offsetLeft - (box.clientWidth - current.offsetWidth) / 2;
  }, [index]);
  return (
    <div ref={strip} className="relative col-span-2 row-start-1 -mx-2 flex overflow-x-auto px-2 pb-1 [scrollbar-width:none] sm:col-span-1 sm:col-start-2 sm:mx-0 sm:p-0">
      {items.map((item, i) => (
        <Thumbnail
          key={i}
          block={item}
          src={chatMediaUrl(missionId, item.file)}
          position={t('chatMedia.position', { index: i + 1, total: items.length })}
          current={i === index}
          onPick={() => onPick(i)}
        />
      ))}
    </div>
  );
}

/** No component of the library is a picture to pick: its fills and its focus, on a plain button. */
function Thumbnail({ block, src, position, current, onPick }: {
  block: ChatMediaBlock;
  src: string;
  position: string;
  current: boolean;
  onPick: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  // There is no smaller file to ask for: a long list loads what its strip
  // shows, where `loading="lazy"` would fetch far past both ends.
  const [seen, setSeen] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (seen || !button.current) return undefined;
    const stop = watchOnScreen(button.current, (visible) => { if (visible) setSeen(true); });
    if (!stop) setSeen(true);
    return () => stop?.();
  }, [seen]);
  return (
    // Out of the Tab order: the arrows already do the same, one item at a time.
    <button
      ref={button}
      type="button"
      tabIndex={-1}
      onClick={onPick}
      aria-label={`${mediaName(block)}, ${position}`}
      title={mediaName(block)}
      aria-current={current || undefined}
      className={cn('shrink-0 rounded-kit-item p-1', KIT_FILL, KIT_FOCUS_INSET, current ? '[--kit-fill:var(--kit-control)]' : '[--kit-fill:transparent]')}
    >
      <span className={cn(
        'flex h-10 w-14 items-center justify-center overflow-hidden rounded-kit-inline bg-kit-surface-2 text-kit-foreground motion-safe:transition-opacity motion-safe:duration-kit-fast',
        !current && 'opacity-50',
      )}>
        {block.kind === 'video' ? <Play aria-hidden="true" className="size-kit-icon-size" />
          : failed ? <ImageOff aria-hidden="true" className="size-kit-icon-size" />
          : seen && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt="" draggable={false} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="h-full w-full object-cover" />
          )}
      </span>
    </button>
  );
}
