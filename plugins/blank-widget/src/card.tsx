/**
 * A blank widget: the page an agent wrote and nothing else, or the way to ask
 * for one. Who wrote it, how fresh it is and what the person may do to the card
 * (name it, empty it, delete it) are in the menu of its header; only a source
 * that stopped answering shows by itself, as a mark there (`useWidgetAbout`).
 *
 * The page never touches the app: `SandboxedDocument` is the frame of a
 * conversation's documents, and its address answers with their headers.
 */
import { createElement, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, Copy, Pencil } from 'lucide-react';
import { copyToClipboard, SandboxedDocument, useAgentLabels, useWidgetAbout, WidgetButton, type WidgetProps } from '@timon/system';
import { apiErrorMessage, Button, confirmAction, formatDateTime, formatRelativeTime, Input, Tile } from '@timon/ui';
import { useFigures, useOnScreen, type FiguresState } from './figures.js';
import { t } from './strings.js';
import { createWidget, deleteWidget, emptyWidget, renameWidget, type BlankWidget, type Outcome } from './widgets.js';

/** The daemon's bound on a title. */
const MAX_TITLE = 120;
/** How often "5 minutes ago" is counted again. */
const AGE_MS = 60_000;

type About = Parameters<typeof useWidgetAbout>[0];
type Actions = About['actions'];
type Fact = About['facts'][number];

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
      aria-label={t('edit.title')} className="mx-3 my-2 flex shrink-0 flex-col gap-2.5 rounded-lg bg-muted/50 p-3">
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

const lastValue = (at: number | null): string => (at === null ? t('live.none') : t('live.last', { age: formatRelativeTime(at) }));

/** What keeps the page from being up to date, one sentence per reason, with the age of what it shows instead. */
function problemsOf({ sources }: BlankWidget, { figures, unreachable }: FiguresState): string[] {
  if (unreachable) return sources.length > 0 || figures?.values != null ? [t('live.unreachable')] : [];
  return Object.entries(figures?.sources ?? {}).flatMap(([id, { status, title, at }]) => {
    const source = title ?? id;
    if (status === 'denied') return [t('live.denied', { source })];
    if (status === 'off') return [`${t('live.off', { source })} ${lastValue(at)}`];
    return status === 'failing' ? [`${t('live.failing', { source })} ${lastValue(at)}`] : [];
  });
}

/** How old what the page shows is: "Live" while its sources answer, else the age of its values. `null` for a page without any. */
function freshness({ sources }: BlankWidget, { figures, unreachable }: FiguresState): Fact | null {
  const readings = Object.values(figures?.sources ?? {});
  if (sources.length > 0 && !unreachable && readings.every(({ status, at }) => status === 'waiting' && at === null)) return { text: t('live.waiting') };
  const readAt = readings.reduce<number | null>((last, { at }) => (at === null ? last : Math.max(last ?? 0, at)), null);
  const at = sources.length > 0 ? readAt : figures?.valuesAt ?? null;
  if (at === null) return null;
  if (!unreachable && readings.some(({ status }) => status === 'live')) return { text: t('live.on'), title: formatDateTime(at) };
  // A source that stopped already says the age of its last value, among the problems.
  if (!unreachable && readings.some(({ status }) => status !== 'waiting')) return null;
  return { text: lastValue(at), title: formatDateTime(at) };
}

/** The page an agent wrote, fed with its figures while it is on screen. Who wrote it and how fresh it is are in the widget's menu. */
function FilledPage({ widget, author, fill, actions }: { widget: BlankWidget; author: string; fill: boolean; actions: Actions }) {
  const box = useRef<HTMLDivElement>(null);
  const state = useFigures(widget, useOnScreen(box));
  const labelOf = useAgentLabels();
  useAges();
  const { updatedAt } = widget;
  const fresh = freshness(widget, state);
  const filled = t('live.filled', { agent: labelOf(author) });
  useWidgetAbout({
    problems: problemsOf(widget, state),
    facts: [
      updatedAt === null ? { text: filled } : { text: `${filled} · ${formatRelativeTime(updatedAt)}`, title: formatDateTime(updatedAt) },
      ...(fresh ? [fresh] : []),
    ],
    actions,
  });
  return (
    // No `min-h-0`: the frame has a least height, and a low card scrolls.
    <div ref={box} className={fill ? 'flex min-w-0 flex-1 flex-col' : 'min-w-0'}>
      <SandboxedDocument
        id={widget.id}
        title={widget.title}
        src={`/api/ui/blank-widgets/${encodeURIComponent(widget.id)}/document?v=${widget.revision}`}
        fill={fill}
        data={state.figures}
      />
    </div>
  );
}

function EmptyPage({ title, actions }: { title: string; actions: Actions }) {
  useWidgetAbout({ problems: [], facts: [], actions });
  return <div className="shrink-0 grow px-4 pb-4 pt-2"><EmptyState title={title} /></div>;
}

/** `templateId`: the card that adds a widget. It takes the place of a deleted one, which would otherwise stay as a hole. */
export function BlankWidgetCard({ widget, handle, className, onReplace, templateId }: WidgetProps & { widget: BlankWidget; templateId: string }) {
  const [editing, setEditing] = useState(false);
  const actions: Actions = [{ key: 'edit', label: t('edit.open'), icon: <Pencil aria-hidden className="size-4" />, onSelect: () => setEditing(true) }];
  return (
    <Tile
      title={widget.title}
      className={className}
      bodyClassName="p-0"
      actions={handle}
    >
      {widget.author !== null ? (
        // A phone stacks its cards at their natural height: no `h-full`, so the page says how tall it is.
        <FilledPage key={`${widget.id}:${widget.revision}`} widget={widget} author={widget.author} fill={className !== undefined} actions={actions} />
      ) : <EmptyPage title={widget.title} actions={actions} />}
      {editing && <EditPanel key={widget.id} widget={widget} onClose={() => setEditing(false)} onGone={() => onReplace?.(templateId)} />}
    </Tile>
  );
}
