'use client';

/** What Timon tells every agent before anything else, as the daemon builds it at spawn: read-only. */
import { useEffect, useState, type ReactElement } from 'react';
import { PillTabs } from '@/components/kit/actions/pill-tabs';
import { CodeBlock } from '@/components/kit/conversation/code-block';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { Breadcrumb } from '@/components/provider-page/provider-page';
import { formatTokens, type AgentInjections } from '@/lib/agent-injections';
import { t } from '@/lib/i18n';
import { mainAgentOf, type MainAgentCandidate } from '@/lib/main-agent';
import { mdToSafeHtml } from '@/lib/markdown';
import { sharedGet } from '@/lib/shared-read';
import { readError } from '../agent-injections/use-agent-injections';

type Loaded = { content: string; tokens: number };
export type Preamble = {
  /** `null`: the main agent gets none. `undefined`: not read yet. */
  loaded: Loaded | null | undefined;
  error: string | null;
};

async function readPreamble(): Promise<Loaded | null> {
  const listRes = await sharedGet('/api/ui/agents');
  if (!listRes.ok) throw new Error(await readError(listRes));
  const list = await listRes.json() as { agents?: MainAgentCandidate[] };
  const agent = mainAgentOf(Array.isArray(list.agents) ? list.agents : []);
  if (!agent) return null;
  const res = await fetch(`/api/ui/agents/${encodeURIComponent(agent)}/injections`, { cache: 'no-store' });
  if (!res.ok) throw new Error(await readError(res));
  const block = (await res.json() as AgentInjections).blocks.find((b) => b.id === 'preamble');
  return block ? { content: block.content, tokens: block.tokens } : null;
}

export function useTimonPreamble(): Preamble {
  const [state, setState] = useState<Preamble>({ loaded: undefined, error: null });
  useEffect(() => {
    let alive = true;
    readPreamble().then(
      (loaded) => { if (alive) setState({ loaded, error: null }); },
      (err: Error) => { if (alive) setState({ loaded: undefined, error: err.message }); },
    );
    return () => { alive = false; };
  }, []);
  return state;
}

/** What there is to say while there is no text. */
function waitingText({ loaded, error }: Preamble): string {
  if (error) return t('timonPreamble.error', { message: error });
  return t(loaded === undefined ? 'timonPreamble.loading' : 'timonPreamble.empty');
}

export function TimonPreambleRow({ preamble, onOpen }: { preamble: Preamble; onOpen: () => void }): ReactElement {
  const { loaded } = preamble;
  return (
    <SettingsSection title={t('settingsPages.instructions.byTimon')}>
      <SettingsRow variant="link" title={t('timonPreamble.title')} disabled={!loaded} onOpen={onOpen}
        description={loaded ? t('settingsPages.instructions.readOnly', { tokens: t('agentInjections.tokens', { n: formatTokens(loaded.tokens) }) }) : waitingText(preamble)} />
    </SettingsSection>
  );
}

type View = 'rendered' | 'source';

export function TimonPreamblePage({ preamble, onBack }: { preamble: Preamble; onBack: () => void }): ReactElement {
  const [view, setView] = useState<View>('rendered');
  const { loaded } = preamble;
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb root={t('settingsDialog.tab.agents.instructions')} name={t('timonPreamble.title')} onBack={onBack} />
      <p className="text-kit-ui text-kit-muted-foreground">{t('timonPreamble.description')}</p>
      {loaded ? (
        <>
          <PillTabs size="xs" aria-label={t('settingsPages.instructions.view')} value={view} onValueChange={(next) => setView(next as View)}
            options={[{ value: 'rendered', label: t('agentInjections.view.rendered') }, { value: 'source', label: t('agentInjections.view.source') }]} />
          {view === 'source'
            ? <CodeBlock code={loaded.content} language="markdown" />
            // `chat-bubble` carries the typography of rendered markdown (globals.css).
            : <div className="chat-bubble rounded-kit-card bg-kit-surface-1 px-5 py-4 text-kit-body" dangerouslySetInnerHTML={{ __html: mdToSafeHtml(loaded.content) }} />}
        </>
      ) : <p role={preamble.error ? 'alert' : undefined} className="text-kit-ui text-kit-muted-foreground">{waitingText(preamble)}</p>}
    </div>
  );
}
