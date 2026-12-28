import type { ComponentProps, ReactNode } from 'react';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_FILL, KIT_FOCUS, KIT_PRESS } from '../states';
import { agentName, headOf, type KitAgent } from './agent-head';

export interface HomeAgentsProps extends ComponentProps<'section'> {
  agents: readonly KitAgent[];
  waitingCards?: ReactNode;
  onChoose: (agent: KitAgent) => void;
  onShowAll: () => void;
}

const LIMIT = 5;

export function HomeAgents({ agents, waitingCards, onChoose, onShowAll, className, ...props }: HomeAgentsProps) {
  const target = cn(KIT_FOCUS, KIT_FILL, KIT_PRESS, 'flex min-h-kit-touch-target min-w-0 flex-col items-center justify-center gap-1 rounded-kit-card p-1 text-kit-small [--kit-fill:transparent]');
  return <section {...props} className={cn('grid min-w-0 gap-3 text-kit-foreground', className)}>
    {waitingCards}
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(4rem,100%),1fr))] gap-3">
      {agents.slice(0, LIMIT).map(agent => <button key={agent.name} type="button" aria-label={agentName(agent)}
        className={target} onClick={() => onChoose(agent)}>
        {headOf(agent, 40)}
        <span className="max-w-full truncate">{agentLabel(agent)}</span>
      </button>)}
      {agents.length > LIMIT && <button type="button" className={cn(target, 'break-words [--kit-fill:var(--kit-control)]')} onClick={onShowAll}>
        {t('kitProduct.others', { count: agents.length - LIMIT })}
      </button>}
    </div>
  </section>;
}
