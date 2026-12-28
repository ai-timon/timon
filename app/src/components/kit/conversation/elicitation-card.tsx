'use client';

import { useId, type ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { DecisionFrame, DecisionOption, type Answered, type CardProps } from './decision-card';

export type ElicitationCardProps = Omit<CardProps, 'onSubmit' | 'onSelect'> & (Answered | {
  title: string;
  /** Who asks and what is expected, under the title. */
  detail?: string;
  submitLabel?: string;
  onSubmit: (data: FormData) => void;
} & (
  { variant: 'options'; options: readonly { value: string; label: string; description?: string }[]; selected?: string; onSelect: (value: string) => void }
  | { variant: 'form'; children: ReactNode }
));

export function ElicitationCard(props: ElicitationCardProps) {
  const id = useId();
  if (props.variant === 'answered') {
    const { variant, ...card } = props;
    return <DecisionFrame {...card} title="" />;
  }
  const { title, detail, submitLabel, onSubmit, ...rest } = props;
  let fields: ReactNode;
  let frame: CardProps;
  let missing = false;
  if (rest.variant === 'options') {
    const { variant, options, selected, onSelect, ...card } = rest;
    frame = card;
    missing = !options.some(o => o.value === selected);
    fields = <div role="radiogroup" aria-labelledby={id} className="space-y-1.5">
      {options.map(({ label, value, description }) => (
        <DecisionOption key={value} required name="choice" value={value} checked={selected === value} onChange={() => onSelect(value)}>
          <span className="min-w-0">{label}{description && <span className="block text-kit-small text-kit-muted-foreground">{description}</span>}</span>
        </DecisionOption>
      ))}
    </div>;
  } else {
    const { variant, children, ...card } = rest;
    frame = card;
    fields = children;
  }
  return (
    <DecisionFrame {...frame} title={title}>
      {detail && <p className="-mt-1.5 text-kit-small text-kit-muted-foreground">{detail}</p>}
      <form className="space-y-3" onSubmit={event => {
        event.preventDefault();
        if (!frame.busy && !missing) {
          const form = event.currentTarget;
          onSubmit(new form.ownerDocument.defaultView!.FormData(form));
        }
      }}>
        <fieldset disabled={frame.busy} className="min-w-0 space-y-2">
          <legend id={id} className="sr-only">{title}</legend>
          {fields}
        </fieldset>
        <div className="flex justify-end">
          <Button type="submit" className="max-sm:min-h-kit-touch-target max-sm:w-full" variant="primary" loading={frame.busy} disabled={missing}>
            {submitLabel ?? t('kitConversation.submit')}
          </Button>
        </div>
      </form>
    </DecisionFrame>
  );
}
