import type { ComponentProps, ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { t } from '@/lib/i18n';
import { Button } from '../actions/button';
import { cn } from '../cn';
import { statusLabel } from '../display/status-dot';
import { KIT_FILL, KIT_FOCUS, KIT_PRESS } from '../states';
import { agentName, dotOf, headOf, type KitAgent } from './agent-head';

export interface HomeAgentsProps extends ComponentProps<'section'> {
  agents: readonly KitAgent[];
  /** What waits for the user, one card each: a question, or the cause of a stop. */
  waiting?: readonly { agent: KitAgent; title?: string; detail?: string }[];
  /** Cards of your own, after the ones above. */
  waitingCards?: ReactNode;
  onChoose: (agent: KitAgent) => void;
  onShowAll: () => void;
}

const LIMIT = 5;

export function HomeAgents({ agents, waiting = [], waitingCards, onChoose, onShowAll, className, ...props }: HomeAgentsProps) {
  const target = cn(KIT_FOCUS, KIT_FILL, KIT_PRESS, 'relative flex min-h-[76px] min-w-0 flex-col items-center gap-1 rounded-kit-card py-1 text-kit-small text-kit-foreground-2 [--kit-fill:transparent]');
  const heading = 'flex min-h-5 items-center justify-between gap-2 text-kit-small font-semibold text-kit-muted-foreground';
  const more = agents.length - LIMIT;
  return <section {...props} className={cn('grid min-w-0 gap-4 text-kit-foreground', className)}>
    {(waiting.length > 0 || waitingCards) && <>
      <h3 className={heading}>{t('kitProduct.waitingForYou')}{waiting.length > 0 && ' · ' + waiting.length}</h3>
      {waiting.map(({ agent, title, detail }) => <button key={agent.name} type="button" onClick={() => onChoose(agent)}
        className={cn('flex min-w-0 items-center gap-3 rounded-kit-card p-3 text-start [--kit-fill:var(--kit-surface-1)]', KIT_FOCUS, KIT_FILL, KIT_PRESS)}>
        {headOf(agent, 32)}
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="truncate text-kit-ui font-semibold">{title ?? agentLabel(agent) + ' · ' + statusLabel(agent.state)}</span>
          {detail && <span className="truncate text-kit-small text-kit-muted-foreground">{detail}</span>}
        </span>
        <ChevronRight aria-hidden="true" className="size-kit-icon-size shrink-0 text-kit-muted-foreground rtl:rotate-180" />
      </button>)}
      {waitingCards}
    </>}
    {(waiting.length > 0 || waitingCards || more > 0) && <h3 className={heading}>
      {t('kitProduct.yourTims')} · {agents.length}
      {more > 0 && <Button variant="link" className="text-kit-small" onClick={onShowAll}>{t('kitProduct.seeAll')}</Button>}
    </h3>}
    <div className="grid grid-cols-4 gap-x-2 gap-y-3 sm:grid-cols-6">
      {agents.slice(0, LIMIT).map(agent => <button key={agent.name} type="button" aria-label={agentName(agent)}
        className={target} onClick={() => onChoose(agent)}>
        <span className="relative inline-flex">
          {headOf(agent, 48)}
          {agent.state !== 'idle' && dotOf(agent, 'absolute -end-0.5 -top-0.5 size-2.5')}
        </span>
        <span className="max-w-full truncate">{agentLabel(agent)}</span>
      </button>)}
      {more > 0 && <button type="button" aria-label={t('kitProduct.others', { count: more })} className={target} onClick={onShowAll}>
        <span className="grid size-12 place-items-center rounded-full bg-kit-surface-2 text-kit-ui font-semibold tabular-nums text-kit-foreground">+{more}</span>
        <span className="max-w-full truncate">{t('kitProduct.othersLabel')}</span>
      </button>}
    </div>
  </section>;
}
