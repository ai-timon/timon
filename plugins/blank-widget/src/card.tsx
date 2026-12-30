/**
 * A blank widget: the page an agent wrote, with its name and the date, or the
 * way to ask for one. What the person may do to the card (name it, empty it,
 * delete it) sits behind one button at its foot, or in the widget's menu when
 * the card is a tab. Not in the header: an island shows the title itself, and
 * would keep an empty line for that button alone.
 *
 * The page never touches the app: `SandboxedDocument` is the frame of a
 * conversation's documents, and its address answers with their headers.
 */
import { createElement, Fragment, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, Copy, Pencil } from 'lucide-react';
import { copyToClipboard, SandboxedDocument, useAgentLabels, WidgetButton, type WidgetProps } from '@timon/system';
import { apiErrorMessage, Button, confirmAction, formatDateTime, formatRelativeTime, Input, Tile, useWidgetMenu } from '@timon/ui';
import { useFigures, useOnScreen, type FiguresState } from './figures.js';
import { t } from './strings.js';
import { createWidget, deleteWidget, emptyWidget, renameWidget, type BlankWidget, type Outcome } from './widgets.js';

/** The daemon's bound on a title. */
const MAX_TITLE = 120;
/** How often "5 minutes ago" is counted again. */
const AGE_MS = 60_000;
/** The card's last line. */
const FOOT = 'flex min-w-0 shrink-0 items-center gap-1.5 py-1 pl-3 pr-1.5';

function failureText(outcome: Extract<Outcome<unknown>, { ok: false }>): string {
  if ((outcome.body as { error?: unknown } | null)?.error === 'too_many_widgets') return t('error.tooMany');
  return outcome.status === 0 ? t('error.unreachable') : apiErrorMessage(outcome.body, { status: outcome.status });
}

/** One gesture at a time, and what the last one that failed answered. */
function useGesture() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const run = async <T,>(gesture: () => Promise<Outcome<T>>): Promise<Outcome<T> | null> => {
    if (busy) return null;
    setBusy(true);
    setError(null);
    const outcome = await gesture();
    if (mounted.current) {
      setBusy(false);
      if (!outcome.ok) setError(failureText(outcome));
    }
    return outcome;
  };
  return { busy, error, run };
}

function TitleField({ value, onChange, disabled }: { value: string; onChange: (value: string) => void; disabled: boolean }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[11.5px] font-medium text-foreground">{t('name.label')}</label>
      <Input id={id} value={value} onChange={(event) => onChange(event.target.value)} maxLength={MAX_TITLE} disabled={disabled}
        placeholder={t('name.placeholder')} autoComplete="off" className="h-8 text-xs md:text-xs" />
    </div>
  );
}

function Failure({ children }: { children: ReactNode }) {
  return <p role="alert" className="text-[11.5px] leading-snug text-destructive">{children}</p>;
}

/**
 * The card the widget window offers: it names a new widget, then gives its
 * place to it. It asks before creating: a card painted in two windows would
 * otherwise create two.
 */
export function NewWidgetCard({ handle, className, onReplace, widgetId }: WidgetProps & { widgetId: (id: string) => string }) {
  const [title, setTitle] = useState('');
  const { busy, error, run } = useGesture();
  const create = async (event: FormEvent) => {
    event.preventDefault();
    const outcome = await run(() => createWidget(title.trim() || t('name.default')));
    if (outcome?.ok && outcome.value) onReplace?.(widgetId(outcome.value.id));
  };
  return (
    <Tile title={t('new.title')} className={className} actions={handle}>
      <form onSubmit={(event) => void create(event)} className="flex min-w-0 flex-col gap-3">
        <p className="text-xs leading-relaxed text-muted-foreground">{t('new.body')}</p>
        <TitleField value={title} onChange={setTitle} disabled={busy} />
        {error && <Failure>{error}</Failure>}
        <Button type="submit" size="sm" disabled={busy} className="self-start">{t('new.create')}</Button>
      </form>
    </Tile>
  );
}

/** What to say to an agent, ready to paste: it names the card, which is how the agent finds it. */
function EmptyState({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  const request = t('empty.example', { title });
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  const label = copied ? t('empty.copied') : t('empty.copy');
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-xs leading-relaxed text-muted-foreground">{t('empty.body')}</p>
      <div className="flex min-w-0 items-start gap-1 rounded-lg bg-muted/60 py-1.5 pl-3 pr-1.5">
        <p className="min-w-0 flex-1 py-1 text-xs leading-relaxed text-foreground [overflow-wrap:anywhere]">{request}</p>
        <WidgetButton title={label} aria-label={label} onClick={() => void copyToClipboard(request).then(setCopied)}
          icon={copied ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />} />
      </div>
      <p className="text-[11.5px] leading-relaxed text-muted-foreground">{t('empty.hint')}</p>
      <span className="sr-only" aria-live="polite">{copied ? t('empty.copied') : ''}</span>
    </div>
  );
}

/** The card's own settings, unfolded under its page, which stays loaded. */
function EditPanel({ widget, onClose, onGone }: { widget: BlankWidget; onClose: () => void; onGone: () => void }) {
  const [title, setTitle] = useState(widget.title);
  const { busy, error, run } = useGesture();
  const save = async (event: FormEvent) => {
    event.preventDefault();
    const next = title.trim();
    if (!next || next === widget.title) { onClose(); return; }
    if ((await run(() => renameWidget(widget.id, next)))?.ok) onClose();
  };
  const empty = async () => {
    const sure = await confirmAction({
      title: t('emptyConfirm.title', { title: widget.title }), description: t('emptyConfirm.body'), confirmLabel: t('edit.empty'), destructive: true,
    });
    if (sure && (await run(() => emptyWidget(widget.id)))?.ok) onClose();
  };
  const remove = async () => {
    const sure = await confirmAction({
      title: t('deleteConfirm.title', { title: widget.title }), description: t('deleteConfirm.body'), confirmLabel: t('edit.delete'), destructive: true,
    });
    if (sure) await run(() => deleteWidget(widget.id, onGone));
  };
  return (
    <form onSubmit={(event) => void save(event)} onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}
      aria-label={t('edit.title')} className="mx-3 mt-2 flex shrink-0 flex-col gap-2.5 rounded-lg bg-muted/50 p-3">
      <TitleField value={title} onChange={setTitle} disabled={busy} />
      {error && <Failure>{error}</Failure>}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button type="submit" size="sm" disabled={busy} className="h-7 px-2.5 text-xs">{t('edit.save')}</Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose} className="h-7 px-2.5 text-xs">{t('edit.cancel')}</Button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {widget.author !== null && (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void empty()} className="h-7 px-2.5 text-xs">{t('edit.empty')}</Button>
        )}
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void remove()}
          className="h-7 px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive">{t('edit.delete')}</Button>
      </div>
    </form>
  );
}

/** Counts the ages on the card again, once a minute. */
function useAges(): void {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((count) => count + 1), AGE_MS);
    return () => clearInterval(timer);
  }, []);
}

/**
 * Who wrote the page, and how old what it shows is: "Live" while its sources
 * answer, else the age of the values an agent sent, else the page's own.
 */
function Signature({ widget: { updatedAt, sources }, author, state: { figures, unreachable } }: { widget: BlankWidget; author: string; state: FiguresState }) {
  const labelOf = useAgentLabels();
  const readings = Object.values(figures?.sources ?? {});
  const readAt = readings.reduce<number | null>((last, { at }) => (at === null ? last : Math.max(last ?? 0, at)), null);
  const live = !unreachable && readings.some(({ status }) => status === 'live');
  const waiting = sources.length > 0 && !unreachable && readings.every(({ status, at }) => status === 'waiting' && at === null);
  const at = sources.length > 0 ? readAt ?? updatedAt : figures?.valuesAt ?? updatedAt;
  const exact = at === null ? '' : at === updatedAt || updatedAt === null ? formatDateTime(at)
    : t('live.dates', { read: formatDateTime(at), written: formatDateTime(updatedAt) });
  return (
    <p className="flex min-w-0 flex-1 items-center gap-1.5 text-[11px] text-muted-foreground">
      <span className="min-w-0 truncate" title={author}>{labelOf(author)}</span>
      {waiting ? <><span aria-hidden>·</span><span className="shrink-0">{t('live.waiting')}</span></> : at !== null && <>
        <span aria-hidden>·</span>
        <time className="shrink-0 tabular-nums" dateTime={new Date(at).toISOString()} title={exact}>{live ? t('live.on') : formatRelativeTime(at)}</time>
      </>}
    </p>
  );
}

/** What keeps the page from being up to date, one line per reason, with the age of what it shows instead. */
function Trouble({ widget, state: { figures, unreachable } }: { widget: BlankWidget; state: FiguresState }) {
  const age = (at: number | null) => (at === null ? t('live.none') : t('live.last', { age: formatRelativeTime(at) }));
  const lines = unreachable
    ? (widget.sources.length > 0 || figures?.values != null ? [{ key: '', text: t('live.unreachable') }] : [])
    : Object.entries(figures?.sources ?? {}).flatMap(([id, { status, title, at }]) => {
      const source = title ?? id;
      if (status === 'denied') return [{ key: id, text: t('live.denied', { source }) }];
      if (status === 'off') return [{ key: id, text: `${t('live.off', { source })} ${age(at)}` }];
      return status === 'failing' ? [{ key: id, text: `${t('live.failing', { source })} ${age(at)}` }] : [];
    });
  if (!lines.length) return null;
  return (
    <div role="status" className="flex min-w-0 shrink-0 flex-col gap-0.5 px-3 pt-1.5">
      {lines.map(({ key, text }) => <p key={key} className="text-[11.5px] leading-snug text-warning [overflow-wrap:anywhere]">{text}</p>)}
    </div>
  );
}

/** The page an agent wrote, fed with its figures while it is on screen. `children` sit between the page and its signature. */
function FilledPage({ widget, author, fill, children, action }: { widget: BlankWidget; author: string; fill: boolean; children: ReactNode; action: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const state = useFigures(widget, useOnScreen(box));
  useAges();
  return (
    <>
      {/* No `min-h-0`: the frame has a least height, and a low card scrolls instead of laying its foot over the page. */}
      <div ref={box} className={fill ? 'flex min-w-0 flex-1 flex-col' : 'min-w-0'}>
        <SandboxedDocument
          id={widget.id}
          title={widget.title}
          src={`/api/ui/blank-widgets/${encodeURIComponent(widget.id)}/document?v=${widget.revision}`}
          fill={fill}
          data={state.figures}
        />
      </div>
      {children}
      <Trouble widget={widget} state={state} />
      <div className={FOOT}>
        <Signature widget={widget} author={author} state={state} />
        {action}
      </div>
    </>
  );
}

/** `templateId`: the card that adds a widget. It takes the place of a deleted one, which would otherwise stay as a hole. */
export function BlankWidgetCard({ widget, handle, className, onReplace, templateId }: WidgetProps & { widget: BlankWidget; templateId: string }) {
  const [editing, setEditing] = useState(false);
  const inMenu = useWidgetMenu([{ key: 'edit', label: t('edit.open'), icon: <Pencil aria-hidden className="size-3" />, onSelect: () => setEditing(true) }]);
  const label = t('edit.open');
  const panel = editing && <EditPanel key={widget.id} widget={widget} onClose={() => setEditing(false)} onGone={() => onReplace?.(templateId)} />;
  const action = !inMenu && <WidgetButton title={label} aria-label={label} aria-expanded={editing} onClick={() => setEditing((open) => !open)}
    className="ml-auto" icon={<Pencil aria-hidden className="size-3.5" />} />;
  return (
    <Tile
      title={widget.title}
      className={className}
      bodyClassName="p-0"
      actions={handle}
    >
      {widget.author !== null ? (
        // A phone stacks its cards at their natural height: no `h-full`, so the page says how tall it is.
        <FilledPage key={`${widget.id}:${widget.revision}`} widget={widget} author={widget.author} fill={className !== undefined} action={action}>
          {panel}
        </FilledPage>
      ) : (
        <>
          <div className="shrink-0 grow px-4 pb-2 pt-2"><EmptyState title={widget.title} /></div>
          {panel}
          {action && <div className={FOOT}>{action}</div>}
        </>
      )}
    </Tile>
  );
}
