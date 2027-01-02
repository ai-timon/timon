'use client';

import { useEffect, useState, type ReactElement } from 'react';
import { toast } from 'sonner';
import { Copy } from 'lucide-react';
import { Textarea } from '@/components/kit/actions/textarea';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { RowMenu } from '@/components/settings/settings-parts';
import { formatTokens } from '@/lib/agent-injections';
import { copyToClipboard } from '@/lib/clipboard';
import { GLOBAL_INSTRUCTIONS_DRAFT, onGlobalInstructionsSaved } from '@/lib/global-instructions';
import { t } from '@/lib/i18n';
import { setSettingsDraft, useSettingsDrafts } from '@/lib/settings-drafts';
import { readError } from '../agent-injections/use-agent-injections';

type Loaded = { content: string; path: string; max_chars: number };

/** A token count as the daemon estimates it everywhere else (~4 characters). */
const tokensOf = (text: string): string => formatTokens(Math.ceil(text.length / 4));

/** The user's global instructions: one markdown file the daemon sends to every agent at each spawn. It owns the file and the cap. */
export function GlobalInstructionsSettings(): ReactElement {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const draft = useSettingsDrafts().drafts[GLOBAL_INSTRUCTIONS_DRAFT];

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const res = await fetch('/api/ui/global-instructions', { cache: 'no-store' });
        if (!alive) return;
        if (!res.ok) { setError(await readError(res)); return; }
        setError(null);
        setLoaded(await res.json() as Loaded);
      } catch (err) {
        if (alive) setError((err as Error).message);
      }
    })();
    const off = onGlobalInstructionsSaved((content) => setLoaded((now) => now && { ...now, content }));
    return () => { alive = false; off(); };
  }, []);

  const text = draft ?? loaded?.content ?? '';
  return (
    <SettingsSection title={t('settingsPages.instructions.everyAgent')}
      actions={loaded && <RowMenu label={t('settingsPages.more')} groups={[{
        // Where it lives: it can be edited in any editor too.
        title: loaded.path,
        items: [{ label: t('agentInjections.copyPath'), icon: <Copy />, onSelect: () => {
          void copyToClipboard(loaded.path).then((ok) => { if (ok) toast.success(t('settingsPages.instructions.pathCopied')); });
        } }],
      }]} />}>
      {error && <p role="alert" className="px-4 py-3 text-kit-ui text-kit-destructive">{t('globalInstructions.error', { message: error })}</p>}
      {!loaded && !error && <p className="px-4 py-3 text-kit-ui text-kit-muted-foreground">{t('globalInstructions.loading')}</p>}
      {loaded && (
        <div className="p-1">
          <Textarea aria-label={t('globalInstructions.title')} variant="with-counter" limit={loaded.max_chars} rows={10} spellCheck={false}
            placeholder={t('settingsPages.instructions.placeholder')}
            note={t('agentInjections.tokens', { n: tokensOf(text) })}
            value={text}
            onChange={(event) => setSettingsDraft(GLOBAL_INSTRUCTIONS_DRAFT, event.target.value === loaded.content ? null : event.target.value)} />
        </div>
      )}
    </SettingsSection>
  );
}
