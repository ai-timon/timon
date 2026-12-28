'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cardActions, DecisionFrame, type Answered, type CardProps } from './decision-card';

interface PlanGroup {
  title: string;
  steps: readonly { title: string; name: string }[];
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
      <ol className="list-inside list-decimal space-y-1">
        {steps.map((step, i) => <li key={i} className="rounded-kit-item bg-kit-surface-2 px-3 py-2 marker:tabular-nums">
          {step.title} <span className="block text-kit-small text-kit-muted-foreground">{step.name}</span>
        </li>)}
      </ol>
      <fieldset id={id} disabled={card.busy} hidden={!editing} className="min-w-0 space-y-2">
        {settings}
        {groups.map((group, i) => group.settings && <div key={i}>
          <Button variant="ghost" icon={<ChevronDown />} aria-expanded={open === i} aria-controls={id + i}
            onClick={() => setOpen(open === i ? undefined : i)}>{group.title}</Button>
          <div id={id + i} hidden={open !== i}>{group.settings}</div>
        </div>)}
      </fieldset>
      <div className={cardActions}>
        {editable && <Button disabled={card.busy} aria-controls={id} aria-expanded={editing}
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
