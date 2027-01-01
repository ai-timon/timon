'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { HeadSlot } from './ask-box-picker';
import { cardActions, DecisionFrame, type Answered, type CardProps } from './decision-card';

interface PlanGroup {
  title: string;
  steps: readonly { title: string; name: string; /** The mini head of the TIM that takes the step. */ head?: ReactNode }[];
  /** Mode and role/model controls, from the caller's catalogue and draft. */
  settings?: ReactNode;
}

export type PlanCardProps = CardProps & (Answered | {
  variant?: 'pending';
  title: string;
  groups: readonly PlanGroup[];
  /** Presets, base branch, landing and note. Keep the draft in the host. */
  settings?: ReactNode;
  onEdit?: () => void;
  onLaunch: () => void;
});

export function PlanCard(props: PlanCardProps) {
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<number>();
  const id = useId();
  if (props.variant === 'answered') {
    const { variant, ...card } = props;
    return <DecisionFrame {...card} title="" />;
  }
  const { groups, title, settings, onEdit, onLaunch, variant, ...card } = props;
  const steps = groups.flatMap(group => group.steps);
  const editable = !!(onEdit || settings || groups.some(group => group.settings));
  return (
    <DecisionFrame {...card} title={title}>
      <ol className="space-y-1">
        {steps.map((step, i) => <li key={i} className="flex min-h-9 items-center gap-2.5 rounded-kit-item bg-kit-surface-2 px-2.5 py-1.5 font-normal text-kit-foreground-2">
          <b aria-hidden="true" className="w-3 shrink-0 text-kit-micro font-[650] tabular-nums text-kit-muted-foreground">{i + 1}</b>
          <p className="min-w-0 flex-1">{step.title}</p>
          <div className="flex max-w-[45%] shrink-0 items-center gap-1.5 text-kit-small text-kit-muted-foreground">
            {step.head && <HeadSlot size={20}>{step.head}</HeadSlot>}
            <span className="truncate">{step.name}</span>
          </div>
        </li>)}
      </ol>
      <fieldset id={id} disabled={card.busy} hidden={!editing} className="min-w-0 space-y-2">
        {settings}
        {groups.map((group, i) => group.settings && <div key={i}>
          <Button size="sm" variant="ghost" className="-ml-2 px-2" aria-expanded={open === i} aria-controls={id + i} onClick={() => setOpen(open === i ? undefined : i)}
            icon={<ChevronDown className={cn('motion-safe:transition-transform motion-safe:duration-kit-fast', open !== i && '-rotate-90')} />}>{group.title}</Button>
          <div id={id + i} hidden={open !== i} className="pt-1">{group.settings}</div>
        </div>)}
      </fieldset>
      <div className={cardActions}>
        {editable && <Button variant="ghost" disabled={card.busy} aria-controls={id} aria-expanded={editing}
          onClick={() => { if (!editing) onEdit?.(); setEditing(!editing); }}>
          {editing ? t('kitConversation.done') : t('kitConversation.edit')}
        </Button>}
        <Button variant="primary" loading={card.busy} disabled={!steps.length} onClick={onLaunch}>
          {t('kitConversation.launch', { count: steps.length })}
        </Button>
      </div>
    </DecisionFrame>
  );
}
