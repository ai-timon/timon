'use client';

/**
 * Settings › Security › Computer use in Timon: whether agents that use the computer may see and act in Timon's own
 * windows. Superadmin only, on the tab (`settings-layout.ts`) and on the daemon route.
 *
 * Full access is confirmed first and stays in amber afterwards: an agent can then approve its own requests.
 */
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { toast } from 'sonner';
import { useInlineConfirm } from '@/components/settings/use-inline-confirm';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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

  if (status === 'loading') return <section className="max-w-3xl" aria-busy="true" />;
  if (status === 'forbidden') return <Note>{t('computerTimonAccess.forbidden')}</Note>;
  if (status === 'error' || !level) return <Note>{t('computerTimonAccess.loadError')}</Note>;

  return (
    <section className="max-w-3xl space-y-2" data-testid="computer-timon-access-settings">
      <h3 className="px-1 text-[12px] font-medium text-muted-foreground">{t('computerTimonAccess.section')}</h3>
      <div className="rounded-xl bg-panel/40 px-4 py-1">
        <div className="flex items-center justify-between gap-4 py-3">
          <div className="min-w-0 flex-1">
            <label id="computer-timon-access-label" className="text-[13px] font-medium leading-snug">{t('computerTimonAccess.title')}</label>
            <div data-level={level} className={`mt-0.5 text-[12px] leading-snug ${level === 'full' ? 'text-warning' : 'text-muted-foreground'}`}>
              {t(`computerTimonAccess.hint.${level}`)}
            </div>
          </div>
          <Select value={level} disabled={saving} onValueChange={(value) => { void choose(value as Level); }}>
            <SelectTrigger aria-labelledby="computer-timon-access-label" className="h-8 w-44 shrink-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEVELS.map((one) => <SelectItem key={one} value={one}>{t(`computerTimonAccess.level.${one}`)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {confirm.question()}
      </div>
    </section>
  );
}

function Note({ children }: { children: string }): ReactElement {
  return <p className="max-w-3xl px-1 text-[12px] text-muted-foreground">{children}</p>;
}
