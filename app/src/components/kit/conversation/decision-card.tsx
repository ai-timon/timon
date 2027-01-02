'use client';

import { useEffect, useId, useImperativeHandle, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Check, ChevronDown, CircleAlert, X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { choiceInput, choiceMark } from '../actions/checkbox';
import { fieldClass } from '../actions/input-field';
import { StatusPill } from '../display/status-pill';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS } from '../states';
import { HeadSlot } from './ask-box-picker';

export interface CardProps extends Omit<ComponentProps<'div'>, 'title' | 'children'> {
  time?: ReactNode;
  head?: ReactNode;
  name?: string;
  /** True only for a newly arrived request in the active conversation. */
  focusOnArrival?: boolean;
  busy?: boolean;
  error?: string;
}

export type Answered = { variant: 'answered'; answer: string };

type FrameProps = CardProps & {
  title: string;
  /** The title is the sentence that opens with the TIM's name ("Indigo wants to run"). */
  spoken?: boolean;
  children?: ReactNode;
  effect?: string;
  actions?: ReactNode;
  answer?: string;
  notice?: string;
};

export const cardActions = 'flex flex-col-reverse gap-2 max-sm:[&_button]:min-h-kit-touch-target sm:flex-row sm:flex-wrap sm:justify-end';
/** Use the kit's native choice controls in a full-width selectable row. */
export function DecisionOption({ children, type = 'radio', ...input }: ComponentProps<'input'>) {
  return (
    <label className={cn(KIT_FILL,
      'flex min-h-kit-touch-target cursor-pointer items-center gap-3 rounded-kit-item px-3 py-2 text-kit-ui [--kit-fill:var(--kit-surface-2)] has-[:checked]:[--kit-fill:var(--kit-surface-4)] has-[:disabled]:cursor-not-allowed')}>
      <span className="relative flex shrink-0 items-center justify-center">
        <input {...input} type={type} className={cn(choiceInput, type === 'radio' ? 'rounded-full' : 'rounded-kit-inline')} />
        {type === 'radio' ? <span aria-hidden="true" className={cn(choiceMark, 'size-1.5 rounded-full bg-current')} />
          : <Check aria-hidden="true" className={cn(choiceMark, 'size-kit-icon-size-sm')} />}
      </span>
      {children}
    </label>
  );
}

/** A sentence whose named part stands out, wherever each language puts it. */
export function emphasise(sentence: (part: string) => string, part: ReactNode): ReactNode {
  const [before, after] = sentence('\uFFFC').split('\uFFFC');
  return <>{before}{part}{after}</>;
}

function FoldedLine({ id, answer, notice, time }: Pick<FrameProps, 'id' | 'answer' | 'notice' | 'time'>) {
  const [expanded, setExpanded] = useState(false);
  const [clipped, setClipped] = useState(false);
  const text = useRef<HTMLSpanElement>(null);
  const label = notice ?? t('kitConversation.answered', { answer: answer ?? '' });
  useEffect(() => {
    const node = text.current!;
    if (expanded) return;
    const measure = () => setClipped(node.scrollWidth > node.clientWidth);
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(node);
    return () => observer?.disconnect();
  }, [label, expanded]);
  return (
    <p id={id} className="flex items-center gap-2 text-kit-small text-kit-muted-foreground motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-base">
      {answer !== undefined ? <Check aria-hidden="true" className="size-kit-icon-size-sm shrink-0 text-kit-success" />
        : <X aria-hidden="true" className="size-kit-icon-size-sm shrink-0" />}
      <span ref={text} className={answer === undefined || expanded ? 'min-w-0 whitespace-pre-wrap' : 'truncate'}>
        {answer === undefined ? label : emphasise(part => t('kitConversation.answered', { answer: part }), <b className="font-semibold text-kit-foreground-2">{answer}</b>)}
      </span>
      {time && <span className="shrink-0 tabular-nums">· {time}</span>}
      {clipped && <button type="button" aria-expanded={expanded} aria-label={label} onClick={() => setExpanded(!expanded)}
        className={cn(KIT_FOCUS, KIT_FILL, 'ml-auto grid size-6 shrink-0 place-items-center rounded-full [--kit-fill:transparent] kit-coarse:size-kit-touch-target')}>
        <ChevronDown aria-hidden="true" className={cn('size-kit-icon-size', expanded && 'rotate-180')} />
      </button>}
    </p>
  );
}

/** Once folded, a request can be read but never submitted again. */
export function DecisionFrame({
  title, spoken, name, head, time, focusOnArrival, busy, error, children, effect, actions, answer, notice, ref, className, ...props
}: FrameProps) {
  const id = useId();
  const node = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => node.current!, []);
  const folded = answer !== undefined || notice !== undefined;
  const takeFocus = useRef(focusOnArrival && !folded);
  useEffect(() => {
    if (takeFocus.current) node.current?.focus();
    takeFocus.current = false;
  }, []);
  return (
    <div {...props} ref={node} role={effect && !folded ? 'alertdialog' : 'group'} tabIndex={-1}
      aria-labelledby={id} aria-describedby={effect && !folded ? id + '-effect' : undefined}
      aria-busy={busy || undefined} className={cn(KIT_FOCUS,
        'min-w-0 space-y-3 rounded-kit-card bg-kit-surface-1 p-4 text-kit-ui text-kit-foreground [overflow-wrap:anywhere] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-kit-base', className)}>
      {folded ? (
        <FoldedLine id={id} answer={answer} notice={notice} time={time} />
      ) : <>
        <div className="flex flex-wrap items-center justify-between gap-2 text-kit-micro tabular-nums text-kit-faint-foreground">
          <StatusPill state="waiting" />
          {time}
        </div>
        {name && !spoken && <div className="flex min-w-0 items-center gap-2 font-semibold">{head && <HeadSlot size={24}>{head}</HeadSlot>}<span className="truncate">{name}</span></div>}
        {spoken && name ? <h3 id={id} className="flex min-w-0 items-center gap-2 text-kit-ui font-normal text-kit-muted-foreground">
          {head && <HeadSlot size={24}>{head}</HeadSlot>}
          <span className="min-w-0">{emphasise(part => title.replace(name, part), <b className="font-semibold text-kit-foreground">{name}</b>)}</span>
        </h3> : <h3 id={id} className="whitespace-pre-line text-kit-title">{title}</h3>}
        {children}
        {effect && <p id={id + '-effect'} className="text-kit-small text-kit-muted-foreground">{effect}</p>}
        {error && <p role="alert" className="flex items-center gap-2 text-kit-small text-kit-destructive">
          <CircleAlert aria-hidden="true" className="size-kit-icon-size-sm shrink-0" />{error}
        </p>}
        {actions}
      </>}
    </div>
  );
}

interface Choice { label: string; description?: string; actor?: 'agent' | 'user' }
interface Question { title: string; options?: readonly Choice[]; multiSelect?: boolean }
export interface Reply { selected: number[]; text: string }
/** What is ticked and typed so far, and the question shown. */
export interface DecisionProgress { answers: readonly Reply[]; index: number }
type Questions = {
  questions: readonly Question[] & { readonly length: 1 | 2 | 3 | 4 };
  onAnswers: (answers: Reply[]) => void;
  /** Given with `onProgressChange` when the caller keeps the answers, for them to outlive the card. Without it the card keeps its own. */
  progress?: DecisionProgress;
  onProgressChange?: (progress: DecisionProgress) => void;
};
type Direct = { question: string; primary: string; secondary: string; onAnswer: (answer: string) => void };

export type DecisionCardProps = CardProps & (
  Answered | { variant: 'denied' | 'expired' } | { variant: 'allowed' | 'pasted'; answer: string }
  | ({ variant?: 'question' | 'pending' } & (Direct | Questions))
);

export function DecisionCard(props: DecisionCardProps) {
  if ('answer' in props) {
    const { variant, ...card } = props;
    return <DecisionFrame {...card} title="" />;
  }
  if ('questions' in props) {
    const { questions, onAnswers, progress, onProgressChange, variant, ...card } = props;
    return <QuestionForm card={card} questions={questions} onAnswers={onAnswers} progress={progress} onProgressChange={onProgressChange} />;
  }
  if ('question' in props) {
    const { question, primary, secondary, onAnswer, variant, ...card } = props;
    return <QuestionForm card={card} questions={[{ title: question }]} direct={{ primary, secondary, onAnswer }}
      onAnswers={answers => onAnswer(answers[0]!.text)} />;
  }
  const { variant, ...card } = props;
  return <DecisionFrame {...card} title="" notice={variant === 'expired' ? t('kitConversation.expired') : t('kitConversation.refused')} />;
}

function QuestionForm({ card: props, questions, direct, onAnswers, progress, onProgressChange }: Questions & { card: CardProps; direct?: Omit<Direct, 'question'> }) {
  const [own, setOwn] = useState<DecisionProgress>(() => ({ answers: questions.map(() => ({ selected: [], text: '' })), index: 0 }));
  const [other, setOther] = useState(false);
  const id = useId();
  const { answers, index: wanted } = progress ?? own;
  const keep = (next: DecisionProgress) => { if (!progress) setOwn(next); onProgressChange?.(next); };
  const missing = answers.findIndex(a => !a.selected.length && !a.text.trim());
  // Answers kept elsewhere may stop on a later question than the first one left open: Send would stay dead there.
  const index = Math.min(wanted, missing < 0 ? questions.length - 1 : missing);
  const question = questions[index]!;
  const reply = answers[index]!;
  const update = (value: Reply) => keep({ answers: answers.map((a, i) => index === i ? value : a), index });
  const last = index === questions.length - 1;
  const canChoose = !!direct || !!question.options?.length;
  const showText = !canChoose || other || (!direct && !!reply.text);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (other) input.current?.focus(); }, [other]);
  function toggle(option: number) {
    const selected = reply.selected.includes(option)
      ? reply.selected.filter(n => n !== option)
      : question.multiSelect ? [...reply.selected, option] : [option];
    update({ ...reply, selected });
  }
  function go(next: number) {
    if (next < 0 || next >= questions.length || (missing >= 0 && next > missing)) return;
    keep({ answers, index: next });
    setOther(false);
    document.getElementById(id + '-tab-' + next)?.focus();
  }
  const otherwise = <Button variant="link" className="min-h-6 max-sm:min-h-kit-touch-target" aria-expanded={showText}
    disabled={props.busy} onClick={() => !direct && reply.text ? input.current?.focus() : setOther(!other)}>{t('kitConversation.other')}</Button>;
  return (
    <DecisionFrame {...props} title={question.title}>
      {questions.length > 1 && <div role="tablist" aria-label={t('kitConversation.questions')} className="flex gap-2">
        {questions.map((q, i) => (
          <Button key={i} id={id + '-tab-' + i} role="tab" aria-selected={index === i} aria-controls={id} aria-label={q.title}
            tabIndex={i === index ? 0 : -1} disabled={props.busy || (missing >= 0 && i > missing)}
            variant={i === index ? 'secondary' : 'ghost'} onClick={() => go(i)}
            onKeyDown={event => {
              const end = missing < 0 ? questions.length - 1 : missing;
              if (event.key === 'Home') go(0);
              else if (event.key === 'End') go(end);
              else if (event.key === 'ArrowLeft') go(index === 0 ? end : index - 1);
              else if (event.key === 'ArrowRight') go(index === end ? 0 : index + 1);
              else return;
              event.preventDefault();
            }}>{i + 1}</Button>
        ))}
      </div>}
      <form id={id} role={questions.length > 1 ? 'tabpanel' : undefined} aria-label={question.title}
        className="space-y-2" onSubmit={event => {
          event.preventDefault();
          if (props.busy || missing === index) return;
          if (!last) go(index + 1);
          else if (missing < 0) onAnswers([...answers]);
        }}>
        {direct && !other && <div className="ml-auto flex w-full flex-col gap-2 sm:w-fit sm:max-w-full">
          <Button className="w-full max-sm:min-h-kit-touch-target" variant="primary" loading={props.busy}
            onClick={() => direct.onAnswer(direct.primary)}>{direct.primary}</Button>
          <Button className="w-full max-sm:min-h-kit-touch-target" disabled={props.busy}
            onClick={() => direct.onAnswer(direct.secondary)}>{direct.secondary}</Button>
          {otherwise}
        </div>}
        {question.options?.map(({ label, description, actor }, i) => (
          <DecisionOption key={i} disabled={props.busy} type={question.multiSelect ? 'checkbox' : 'radio'}
            name={id} checked={reply.selected.includes(i)}
            // Clicking a checked radio again must allow a text-only answer.
            onClick={() => toggle(i)} onChange={() => {}}>
            <span>{label}{description && <span className="block text-kit-small text-kit-muted-foreground">{description}</span>}</span>
            {actor && <span className="ml-auto shrink-0 rounded-kit-chip bg-kit-control px-2 py-0.5 text-kit-small text-kit-foreground-2">
              {actor === 'agent' ? props.name ?? t('kitConversation.agent') : t('kitConversation.you')}
            </span>}
          </DecisionOption>
        ))}
        {canChoose && (!direct || other) && otherwise}
        {showText && <textarea ref={input} rows={2} aria-label={question.title} value={reply.text} disabled={props.busy}
          onChange={event => update({ ...reply, text: event.target.value })}
          className={cn(fieldClass(undefined), 'block h-auto min-h-16 kit-coarse:min-h-16 resize-none rounded-kit-card py-2.5 text-kit-body [field-sizing:content] kit-coarse:text-base')} />}
        {(!direct || other) && <div className="flex justify-end pt-1"><Button type="submit" variant="primary" className="max-sm:min-h-kit-touch-target max-sm:w-full"
          loading={props.busy} disabled={missing === index}>{last ? t('kitConversation.send') : t('kitConversation.next')}</Button></div>}
      </form>
    </DecisionFrame>
  );
}
