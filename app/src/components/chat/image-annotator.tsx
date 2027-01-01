'use client';

/**
 * Areas drawn on an image, a note for each, and the whole put in the message
 * as one attachment: nothing leaves before the person sends. It fills the
 * window that shows the image and takes any image, by its address and its name.
 *
 * The areas are held by what opens it (`marks`), so leaving loses nothing.
 */

import { createContext, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactElement } from 'react';
import { Plus, Trash2 } from 'lucide-react';

import { Button, IconButton, Textarea } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { Count } from '@/components/kit/display/count';
import { KIT_FOCUS, KIT_FOCUS_INSET } from '@/components/kit/states';
import { flattenMarks } from '@/lib/annotated-image';
import { bytesToBase64 } from '@/lib/base64';
import { t } from '@/lib/i18n';
import { areaBetween, moveArea, nextArea, notesText, resizeArea, type Area, type ImageMark, type Point } from '@/lib/image-marks';
import { depositAttachment, MAX_BOX_ITEMS } from '@/lib/pending-attachments';
import { useImageZoom } from './use-image-zoom';
import { ZoomControls } from './viewer-controls';

/** Where an annotated image goes: the message being written in this conversation. */
export type AnnotationTarget = {
  /** The box of its composer (`draftKey(agent, mission)`). */
  box: string;
  focusComposer: () => void;
};

/** None where the person cannot write: the images there have no Annotate button. */
export const AnnotationTargetContext = createContext<AnnotationTarget | null>(null);

/** A smaller trace is a click, in pixels on screen. */
const MIN_TRACE = 16;
/** A press that moves less than this is a click on the area. */
const CLICK_SLOP = 3;
/** How far an arrow key moves or resizes an area, as a part of the image. */
const KEY_STEP = 0.01;
const NOTE_MAX_CHARS = 2000;

const KEY_MOVES: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-KEY_STEP, 0], ArrowRight: [KEY_STEP, 0], ArrowUp: [0, -KEY_STEP], ArrowDown: [0, KEY_STEP],
};

type Gesture = { pointer: number; from: Point; x: number; y: number } & (
  | { kind: 'trace' }
  | { kind: 'move' | 'resize'; mark: ImageMark }
);

/** An outline is what is drawn here, not the edge of a control: two tones, to show on any picture. */
const MARK_LINE = 'rounded-kit-inline border-[3px] border-kit-primary shadow-[0_0_0_1.5px_var(--kit-primary-foreground),inset_0_0_0_1.5px_var(--kit-primary-foreground)]';
/** The number of an area, on the image and beside its note. */
const NUMBER = 'size-6 px-0 text-kit-ui bg-kit-primary text-kit-primary-foreground';

const placeOf = ({ x, y, width, height }: Area) => ({ left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` });

export function ImageAnnotator({ image, marks, onMarks, box, titleId, onBack, onAdded }: {
  /** `file`: its file name, for the agent, when `name` is a caption. */
  image: { src: string; name: string; file?: string };
  marks: readonly ImageMark[];
  onMarks: (change: (marks: readonly ImageMark[]) => readonly ImageMark[]) => void;
  box: string;
  /** Id for the title, which names the window. */
  titleId: string;
  onBack: () => void;
  onAdded: () => void;
}): ReactElement {
  const hintId = useId();
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [draft, setDraft] = useState<Area | null>(null);
  const [adding, setAdding] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const zoom = useImageZoom({ enabled: size !== null, pan: false, gestures: stage });

  /** What takes the focus once it is drawn. */
  const focusNext = useRef<string | null>('[data-add-area]');
  useLayoutEffect(() => {
    if (!focusNext.current) return;
    const target = root.current?.querySelector<HTMLElement>(focusNext.current);
    focusNext.current = null;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: 'nearest' });
  });
  // An on-screen keyboard takes its room after the focus: the note being written stays in sight.
  useEffect(() => {
    const box = list.current;
    if (!box || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      if (box.contains(document.activeElement)) document.activeElement?.scrollIntoView({ block: 'nearest' });
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const place = (id: string, area: Area) => onMarks((known) => known.map((mark) => (mark.id === id ? { ...mark, ...area } : mark)));
  const add = (area: Area, focus: 'mark' | 'note') => {
    const id = crypto.randomUUID();
    onMarks((known) => [...known, { ...area, id, note: '' }]);
    focusNext.current = `[data-${focus}="${id}"]`;
  };
  const remove = (id: string) => {
    onMarks((known) => known.filter((mark) => mark.id !== id));
    focusNext.current = '[data-add-area]';
  };

  const partAt = (event: PointerEvent): Point => {
    const shown = zoom.imageRef.current!.getBoundingClientRect();
    return { x: (event.clientX - shown.left) / (shown.width || 1), y: (event.clientY - shown.top) / (shown.height || 1) };
  };
  const cancelGesture = () => {
    const current = gesture.current;
    gesture.current = null;
    setDraft(null);
    if (current && current.kind !== 'trace') place(current.mark.id, current.mark);
  };
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    // A mouse never pinches, and capturing it would take the scrollbars away.
    if (event.pointerType !== 'mouse') {
      // The mouse events a browser adds after a tap would take the focus back from the note.
      event.preventDefault();
      zoom.pointer.onPointerDown(event);
    }
    // A second finger zooms: what the first one had begun was not meant.
    if (!event.isPrimary) return cancelGesture();
    const target = event.target as Element;
    if (!size || !target.closest('[data-annotated-image]')) return;
    const start = { pointer: event.pointerId, from: partAt(event), x: event.clientX, y: event.clientY };
    const id = target.closest('[data-mark]')?.getAttribute('data-mark');
    const mark = marks.find((known) => known.id === id);
    gesture.current = mark ? { ...start, kind: target.closest('[data-handle]') ? 'resize' : 'move', mark } : { ...start, kind: 'trace' };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    zoom.pointer.onPointerMove(event);
    const current = gesture.current;
    if (current?.pointer !== event.pointerId) return;
    const at = partAt(event);
    if (current.kind === 'trace') setDraft(areaBetween(current.from, at));
    else place(current.mark.id, (current.kind === 'move' ? moveArea : resizeArea)(current.mark, at.x - current.from.x, at.y - current.from.y));
  };
  const onPointerUp = (event: PointerEvent) => {
    zoom.pointer.onPointerUp(event);
    const current = gesture.current;
    if (current?.pointer !== event.pointerId) return;
    if (event.type !== 'pointerup') return cancelGesture();
    if (current.kind === 'trace') {
      const area = areaBetween(current.from, partAt(event));
      const shown = zoom.imageRef.current!.getBoundingClientRect();
      if (area.width * shown.width >= MIN_TRACE && area.height * shown.height >= MIN_TRACE) add(area, 'note');
    } else if (Math.hypot(event.clientX - current.x, event.clientY - current.y) <= CLICK_SLOP) {
      cancelGesture();
      root.current?.querySelector<HTMLElement>(`[data-note="${current.mark.id}"]`)?.focus();
    }
    gesture.current = null;
    setDraft(null);
  };

  const onMarkKey = (event: KeyboardEvent, mark: ImageMark): boolean => {
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const by = KEY_MOVES[event.key];
    if (by) place(mark.id, (event.shiftKey ? resizeArea : moveArea)(mark, ...by));
    else if (event.key === 'Delete' || event.key === 'Backspace') remove(mark.id);
    else if (event.key === 'Enter') root.current?.querySelector<HTMLElement>(`[data-note="${mark.id}"]`)?.focus();
    else return false;
    event.preventDefault();
    return true;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as Element;
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      onBack();
      return;
    }
    if (target.closest('textarea')) return;
    const mark = marks.find(({ id }) => id === target.getAttribute('data-mark'));
    if (!mark || !onMarkKey(event, mark)) zoom.onKeyDown(event);
  };

  const addToMessage = async () => {
    const number = root.current?.querySelector('[data-mark-number]');
    if (!zoom.imageRef.current || !number) return;
    setAdding(true);
    setRefusal(null);
    try {
      // The colours as painted: a canvas does not read the tokens.
      const { backgroundColor, color } = getComputedStyle(number);
      const { blob, mediaType } = await flattenMarks(zoom.imageRef.current, marks, { line: backgroundColor, ink: color });
      const base64 = bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
      // Gone back to the image meanwhile.
      if (!root.current) return;
      const result = depositAttachment(box, { kind: 'image', label: image.name, mediaType, base64, notes: { count: marks.length, text: notesText(image, marks) } });
      // Still busy while the window closes: a second click would add it twice.
      if (result.ok) return onAdded();
      setRefusal(result.reason === 'box-full' ? t('chatMedia.annotate.boxFull', { max: MAX_BOX_ITEMS })
        : t(result.reason === 'too-large' ? 'chatMedia.annotate.tooLarge' : 'chatMedia.annotate.failed'));
    } catch {
      setRefusal(t('chatMedia.annotate.failed'));
    }
    setAdding(false);
  };

  return (
    <div ref={root} className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      <div className="flex shrink-0 items-center gap-2 py-1 pl-4 pr-1 sm:py-3 sm:pl-6 sm:pr-4">
        <h2 id={titleId} className="min-w-0 flex-1 truncate text-kit-title" title={image.name}>{t('chatMedia.annotate.title', { name: image.name })}</h2>
        <Button variant="ghost" onClick={onBack}>{t('chatMedia.annotate.back')}</Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div
            ref={stage}
            role="group"
            aria-label={image.name}
            tabIndex={0}
            className={cn('relative isolate min-h-0 flex-1 touch-none select-none overflow-hidden', KIT_FOCUS_INSET)}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {/* The padding leaves room for the numbers and handles at the edges of the image. */}
            <div ref={zoom.viewRef} tabIndex={-1} className="absolute inset-0 flex touch-none overflow-auto p-4 [container-type:size]">
              <div
                data-annotated-image=""
                className={cn('relative m-auto shrink-0 cursor-crosshair touch-none', !size && 'invisible')}
                // The box of the fitted image, known from its proportions alone: the areas are placed in it.
                style={zoom.imageStyle ?? (size ? { width: `min(${size.width}px, 100cqw, ${100 * size.width / size.height}cqh)`, aspectRatio: `${size.width} / ${size.height}` } : undefined)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={zoom.imageRef}
                  src={image.src}
                  alt={image.name}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  onLoad={(event) => setSize({ width: event.currentTarget.naturalWidth || 1, height: event.currentTarget.naturalHeight || 1 })}
                  // The view of the image says what is wrong, and offers to try again.
                  onError={onBack}
                  className="block size-full"
                />
                {marks.map((mark, i) => (
                  <button
                    key={mark.id}
                    type="button"
                    data-mark={mark.id}
                    aria-label={t('chatMedia.annotate.area', { number: i + 1 })}
                    aria-describedby={hintId}
                    // The smaller one on top: an area drawn around another does not cover it.
                    style={{ ...placeOf(mark), zIndex: Math.round(100 * (1 - mark.width * mark.height)) }}
                    className={cn('absolute cursor-move touch-none', MARK_LINE, KIT_FOCUS)}
                  >
                    <Count data-mark-number="" value={i + 1} className={cn(NUMBER, 'absolute -left-3 -top-3')} />
                    <span data-handle="" className="absolute -bottom-3 -right-3 grid size-6 cursor-nwse-resize place-items-center kit-coarse:-bottom-[22px] kit-coarse:-right-[22px] kit-coarse:size-kit-touch-target">
                      <span className="size-4 rounded-kit-control bg-kit-primary shadow-[0_0_0_1.5px_var(--kit-primary-foreground)]" />
                    </span>
                  </button>
                ))}
                {draft && <span aria-hidden="true" style={placeOf(draft)} className={cn('pointer-events-none absolute z-[101]', MARK_LINE)} />}
              </div>
            </div>
          </div>
          <span id={hintId} className="sr-only">{t('chatMedia.annotate.areaKeys')}</span>
          <ZoomControls zoom={zoom} ready={size !== null} className="shrink-0 justify-end px-6 pb-3 pt-2 text-kit-ui tabular-nums max-sm:hidden" />
        </div>

        <section aria-label={t('chatMedia.annotate.notes')} className="flex min-h-0 shrink-0 flex-col gap-3 bg-kit-surface-1 p-4 max-sm:max-h-[50%] max-sm:rounded-t-kit-sheet sm:mb-3 sm:mr-3 sm:w-80 sm:rounded-kit-island">
          <h3 className="text-kit-title max-sm:hidden">{t('chatMedia.annotate.notes')}</h3>
          {marks.length === 0 && <p id={`${hintId}-empty`} className="text-kit-ui font-normal text-kit-muted-foreground">{t('chatMedia.annotate.empty')}</p>}
          {/* The inner margin keeps the focus ring of a field from being cut. */}
          <ol ref={list} className={cn('-m-1 flex min-h-0 flex-col gap-3 overflow-y-auto p-1 sm:flex-1', marks.length === 0 && 'max-sm:hidden')}>
            {marks.map((mark, i) => (
              <li key={mark.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2">
                <Count aria-hidden="true" value={i + 1} className={cn(NUMBER, 'mt-2')} />
                <Textarea
                  label={null}
                  aria-label={t('chatMedia.annotate.note', { number: i + 1 })}
                  placeholder={t('chatMedia.annotate.placeholder')}
                  data-note={mark.id}
                  maxLength={NOTE_MAX_CHARS}
                  value={mark.note}
                  onChange={(event) => {
                    const note = event.target.value;
                    onMarks((known) => known.map((other) => (other.id === mark.id ? { ...other, note } : other)));
                  }}
                  className="scroll-my-1 resize-none"
                />
                <IconButton icon={<Trash2 />} aria-label={t('chatMedia.annotate.remove', { number: i + 1 })} onClick={() => remove(mark.id)} />
              </li>
            ))}
          </ol>
          {refusal && <p role="alert" className="shrink-0 text-kit-ui font-normal text-kit-destructive">{refusal}</p>}
          <div className="flex shrink-0 flex-wrap justify-end gap-2 sm:flex-col-reverse sm:flex-nowrap">
            <Button data-add-area="" variant="ghost" icon={<Plus />} onClick={() => add(nextArea(marks.length), 'mark')}>{t('chatMedia.annotate.addArea')}</Button>
            <Button variant="primary" className="max-sm:flex-1" disabled={marks.length === 0} aria-describedby={marks.length === 0 ? `${hintId}-empty` : undefined} loading={adding} onClick={() => { void addToMessage(); }}>{t('chatMedia.annotate.add')}</Button>
          </div>
        </section>
      </div>
    </div>
  );
}
