'use client';

/**
 * Settings › Security & data › Computer use in Timon: whether agents that use the computer may see and act in Timon's own
 * windows. Superadmin only, on the tab (`settings-layout.ts`) and on the daemon route.
 *
 * Full access is confirmed first and stays in amber afterwards: an agent can then approve its own requests.
 */
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { toast } from 'sonner';
import { Select } from '@/components/kit/actions/select';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { PaneNote, PaneSkeleton } from '@/components/settings/settings-pane';
import { useInlineConfirm } from '@/components/settings/use-inline-confirm';
import { apiErrorMessage } from '@/lib/api-error';
import { t } from '@/lib/i18n';

const LEVELS = ['off', 'protected', 'full'] as const;
type Level = (typeof LEVELS)[number];

const ENDPOINT = '/api/ui/computer/timon-access';

const levelOf = (body: unknown): Level | null => {
  const level = (body as { level?: unknown } | null)?.level;
  return LEVELS.find((one) => one === level) ?? null;
};

export function ComputerTimonAccessSettings(): ReactElement {
  const [level, setLevel] = useState<Level | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'forbidden' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const confirm = useInlineConfirm();

  const load = useCallback(async () => {
    try {
      const response = await fetch(ENDPOINT, { cache: 'no-store' });
      const read = response.ok ? levelOf(await response.json()) : null;
      setLevel(read);
      setStatus(read ? 'ready' : response.status === 401 || response.status === 403 ? 'forbidden' : 'error');
    } catch {
      setStatus('error');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const choose = async (next: Level): Promise<void> => {
    if (next === level) return;
    if (next === 'full' && !(await confirm.ask({
      title: t('computerTimonAccess.confirmFull.title'),
      description: t('computerTimonAccess.confirmFull.description'),
      confirmLabel: t('computerTimonAccess.confirmFull.confirm'),
      destructive: true,
    }))) return;
    setSaving(true);
    try {
      const response = await fetch(ENDPOINT, {
        method: 'PUT', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ level: next }),
      });
      const body: unknown = await response.json().catch(() => null);
      const saved = response.ok ? levelOf(body) : null;
      if (saved) {
        setLevel(saved);
        toast.success(t('computerTimonAccess.saved'));
      } else {
        toast.error(apiErrorMessage(body, t('computerTimonAccess.saveError')));
      }
    } catch {
      toast.error(t('computerTimonAccess.saveError'));
    } finally {
      setSaving(false);
    }
  };

  if (status === 'loading') return <PaneSkeleton rows={1} />;
  if (status === 'forbidden') return <PaneNote>{t('computerTimonAccess.forbidden')}</PaneNote>;
  if (status === 'error' || !level) return <PaneNote role="alert">{t('computerTimonAccess.loadError')}</PaneNote>;

  return (
    <SettingsSection data-testid="computer-timon-access-settings">
      <SettingsRow
        variant="select"
        title={t('computerTimonAccess.title')}
        description={<span data-level={level} className={level === 'full' ? 'text-kit-warning' : undefined}>{t(`computerTimonAccess.hint.${level}`)}</span>}
        control={(p) => (
          <Select {...p} size="sm" disabled={p.disabled || saving} value={level}
            options={LEVELS.map((one) => ({ value: one, label: t(`computerTimonAccess.level.${one}`) }))}
            onValueChange={(value) => { void choose(value as Level); }} />
        )}
        below={confirm.question()}
      />
    </SettingsSection>
  );
}
