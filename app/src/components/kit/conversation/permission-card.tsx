'use client';

import { useEffect, useRef, useState } from 'react';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { CodeBlock } from './code-block';
import { cardActions, DecisionFrame, type Answered, type CardProps } from './decision-card';

export type PermissionCardProps = CardProps & { name: string } & (
  Answered | { variant: 'expired'; at: string } | {
    variant?: 'pending';
    command: string;
    effect: string;
    /** Supplied by the caller's clock. Zero closes the request even before the next update. */
    seconds: number;
    onDecide: (allow: boolean) => void;
  }
);

const ANNOUNCE_AT = [10, 30];

function Countdown({ seconds }: { seconds: number }) {
  const previous = useRef(seconds + 1);
  const [announcement, announce] = useState('');
  const delay = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  const label = t('kitConversation.delay', { delay });
  useEffect(() => {
    if (ANNOUNCE_AT.some(n => previous.current > n && seconds <= n)) announce(label);
    previous.current = seconds;
  }, [seconds, label]);
  return <>
    <span className="text-kit-small tabular-nums text-kit-muted-foreground">{label}</span>
    <span aria-live="polite" className="sr-only">{announcement}</span>
  </>;
}

export function PermissionCard(props: PermissionCardProps) {
  if (props.variant === 'answered') {
    const { variant, ...card } = props;
    return <DecisionFrame {...card} title="" />;
  }
  if (props.variant === 'expired') {
    const { at, name, variant, ...card } = props;
    return <DecisionFrame {...card} title="" notice={t('kitConversation.timeout', { name, at })} />;
  }
  const { command, effect, seconds, onDecide, variant, name, head, ...card } = props;
  if (!(seconds > 0)) return <DecisionFrame {...card} title="" notice={t('kitConversation.expired')} />;
  return (
    <DecisionFrame {...card} spoken name={name} head={head} title={t('kitConversation.run', { name })} effect={effect}
      time={<Countdown seconds={Math.ceil(seconds)} />}
      actions={<div className={cardActions}>
        <Button variant="ghost" disabled={card.busy} onClick={() => onDecide(false)}>{t('kitConversation.refuse')}</Button>
        <Button variant="primary" disabled={card.busy} onClick={() => onDecide(true)}>{t('kitConversation.allow')}</Button>
      </div>}>
      <CodeBlock variant="short" code={command} />
    </DecisionFrame>
  );
}
