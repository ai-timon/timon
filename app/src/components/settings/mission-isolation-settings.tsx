'use client';

/**
 * Settings › Security & data › Mission isolation: the mission fence (`host.isolation`).
 * Superadmin only, on the tab (`settings-layout.ts`) and on the daemon route.
 *
 * One card of rows. The first says what a mission launched now gets, from
 * the daemon's verdict, never from the mode: `auto` on a machine without the
 * mechanism reads as unprotected, in amber. The next ones set the mode, the
 * Unix sockets and the per-agent or per-project exceptions, whose paths only
 * show on their own page. The last ones say what the missions of the other
 * accounts get here (confined, refused, or trusted by the configuration file,
 * the only place that trusts them), and those of other computers.
 */
import { useCallback, useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Input } from '@/components/kit/actions/input';
import { PillTabs } from '@/components/kit/actions/pill-tabs';
import { Switch } from '@/components/kit/actions/switch';
import { Textarea } from '@/components/kit/actions/textarea';
import { SettingsRow } from '@/components/kit/display/settings-row';
import type { Status } from '@/components/kit/display/status-dot';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { PaneNote, PaneSkeleton, RowStatus, SettingsSubpageView } from '@/components/settings/settings-pane';
import { useInlineConfirm } from '@/components/settings/use-inline-confirm';
import { t } from '@/lib/i18n';
import {
  accountsSummary, accountsTone, draftsProblem, exceptionsSummary, fetchMissionIsolation, fromDrafts, isolationSummary, isolationTone,
  MissionIsolationError, remoteExecutionSummary, remoteExecutionTone, saveMissionIsolation, toDrafts,
  type ExceptionDraft, type FenceExceptions, type IsolationMode, type IsolationPatch, type IsolationSettingsState, type IsolationTone,
} from '@/lib/mission-isolation';

const MODES: readonly IsolationMode[] = ['auto', 'enforce', 'off'];

const TONE: Record<IsolationTone, Status> = {
  active: 'done',
  inactive: 'waiting',
  off: 'waiting',
  altered: 'blocked',
  refusing: 'blocked',
};

const WARNING = 'text-kit-warning';

export function MissionIsolationSettings(): ReactElement {
  const [state, setState] = useState<IsolationSettingsState | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'forbidden' | 'error'>('loading');
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState<'status' | 'accounts' | null>(null);
  const [editing, setEditing] = useState(false);
  const confirm = useInlineConfirm();

  const load = useCallback(async () => {
    try {
      setState(await fetchMissionIsolation());
      setStatus('ready');
    } catch (err) {
      setStatus(err instanceof MissionIsolationError && (err.status === 401 || err.status === 403) ? 'forbidden' : 'error');
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async (patch: IsolationPatch, done: string): Promise<boolean> => {
    setSaving(true);
    try {
      setState(await saveMissionIsolation(patch));
      toast.success(t(done));
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
      void load();
      return false;
    } finally {
      setSaving(false);
    }
  };

  const setMode = async (mode: IsolationMode): Promise<void> => {
    if (mode === 'off' && !(await confirm.ask({
      title: t('missionIsolation.confirmOff.title'),
      description: t('missionIsolation.confirmOff.description'),
      confirmLabel: t('missionIsolation.confirmOff.confirm'),
      destructive: true,
    }, 'mode'))) return;
    await save({ filesystem: mode }, 'missionIsolation.saved');
  };

  const setSockets = async (allow: boolean): Promise<void> => {
    if (allow && !(await confirm.ask({
      title: t('missionIsolation.confirmSockets.title'),
      description: t('missionIsolation.confirmSockets.description'),
      confirmLabel: t('missionIsolation.confirmSockets.confirm'),
      destructive: true,
    }, 'sockets'))) return;
    await save({ unixSockets: allow ? 'allow' : 'deny' }, 'missionIsolation.saved');
  };

  if (status === 'loading') return <PaneSkeleton rows={4} />;
  if (status === 'forbidden') return <PaneNote>{t('missionIsolation.forbidden')}</PaneNote>;
  if (status === 'error' || !state) return <PaneNote role="alert">{t('missionIsolation.loadError')}</PaneNote>;

  const { status: verdict, settings } = state;
  const accounts = verdict.accounts;
  const remote = verdict.remoteExecution;
  const tone = isolationTone(verdict);
  const exposed = !verdict.enforced;
  const socketsAllowed = settings.unixSockets === 'allow';

  if (editing) {
    return (
      <ExceptionsPage
        exceptions={settings.exceptions}
        onBack={() => setEditing(false)}
        onSave={async (exceptions) => {
          if (await save({ exceptions }, 'missionIsolation.exceptions.saved')) setEditing(false);
        }}
      />
    );
  }

  const toggle = (which: 'status' | 'accounts') => (
    <Button size="sm" variant="ghost" aria-expanded={details === which} onClick={() => setDetails((now) => (now === which ? null : which))}>
      {t(details === which ? 'missionIsolation.hideDetails' : 'missionIsolation.showDetails')}
    </Button>
  );

  return (
    <SettingsSection aria-label={t('missionIsolation.section')} data-testid="mission-isolation-settings">
      <SettingsRow
        variant="action"
        title={t('missionIsolation.status.title')}
        description={<>
          <RowStatus state={TONE[tone]} data-tone={tone}>{t(`missionIsolation.tone.${tone}`)}</RowStatus>
          <span className={exposed ? `block ${WARNING}` : 'block'}>
            {isolationSummary(verdict)}
            {exposed && ` ${t('missionIsolation.exposed')}`}
            {!exposed && verdict.gaps.length > 0 && ` · ${t('missionIsolation.gapCount', { count: verdict.gaps.length })}`}
          </span>
        </>}
        control={() => toggle('status')}
        below={details === 'status' && (
          <DaemonNotes>
            <p className="m-0">{verdict.message}</p>
            {verdict.gaps.length > 0 && <NoteList notes={verdict.gaps} />}
          </DaemonNotes>
        )}
      />

      <SettingsRow
        variant="segmented"
        title={t('missionIsolation.mode.title')}
        description={t(`missionIsolation.mode.${settings.filesystem}Hint`)}
        control={({ disabled, ...p }) => (
          <PillTabs {...p} aria-label={t('missionIsolation.mode.title')} aria-disabled={disabled || saving || undefined} size="xs"
            options={MODES.map((mode) => ({ value: mode, label: t(`missionIsolation.mode.${mode}`) }))}
            value={settings.filesystem} onValueChange={(value) => { void setMode(value as IsolationMode); }} />
        )}
        below={confirm.question('mode')}
      />

      <SettingsRow
        variant="switch"
        title={t('missionIsolation.sockets.title')}
        description={<span className={socketsAllowed ? WARNING : undefined}>
          {t(socketsAllowed ? 'missionIsolation.sockets.allowed' : 'missionIsolation.sockets.denied')}
        </span>}
        control={(p) => <Switch {...p} disabled={p.disabled || saving} checked={socketsAllowed} onCheckedChange={(checked) => { void setSockets(checked); }} />}
        below={confirm.question('sockets')}
      />

      <SettingsRow
        variant="link"
        title={t('missionIsolation.exceptions.title')}
        description={exceptionsSummary(settings.exceptions)}
        disabled={saving}
        onOpen={() => setEditing(true)}
      />

      {accounts && (
        <SettingsRow
          variant="action"
          title={t('missionIsolation.accounts.title')}
          description={<>
            <RowStatus state={TONE[accountsTone(accounts)]} data-tone={accounts.launch}>{t(`missionIsolation.accounts.tone.${accounts.launch}`)}</RowStatus>
            <span className={accounts.launch === 'confined' ? 'block' : `block ${WARNING}`}>{accountsSummary(accounts)}</span>
          </>}
          control={accounts.limits.length > 0 ? () => toggle('accounts') : undefined}
          below={details === 'accounts' && accounts.limits.length > 0 && <DaemonNotes><NoteList notes={accounts.limits} /></DaemonNotes>}
        />
      )}

      {remote && (
        <SettingsRow
          variant="action"
          title={t('missionIsolation.remote.title')}
          description={<>
            <RowStatus state={TONE[remoteExecutionTone(remote)]} data-tone={remote.state}>{t(`missionIsolation.remote.tone.${remote.state}`)}</RowStatus>
            <span className={remote.state === 'qualified' ? 'block' : `block ${WARNING}`}>{remoteExecutionSummary(remote)}</span>
          </>}
        />
      )}
    </SettingsSection>
  );
}

/** What the daemon says of itself, in English like `timon doctor`. */
function DaemonNotes({ children }: { children: ReactNode }): ReactElement {
  return <div lang="en" className="flex flex-col gap-1.5 rounded-kit-item bg-kit-surface-2 px-3 py-2.5 text-kit-small text-kit-foreground-2">{children}</div>;
}

function NoteList({ notes }: { notes: readonly string[] }): ReactElement {
  return <ul className="m-0 flex list-disc flex-col gap-1 ps-4">{notes.map((note) => <li key={note}>{note}</li>)}</ul>;
}

/**
 * The exceptions, edited as a whole and saved in one write: a name, whether
 * it may open Unix sockets, and the extra paths it may write, one per line.
 */
function ExceptionsPage({ exceptions, onBack, onSave }: {
  exceptions: FenceExceptions;
  onBack: () => void;
  onSave: (exceptions: FenceExceptions) => Promise<void>;
}): ReactElement {
  const [drafts, setDrafts] = useState<ExceptionDraft[]>(() => toDrafts(exceptions));
  const [busy, setBusy] = useState(false);
  const problem = draftsProblem(drafts);

  const update = (index: number, patch: Partial<ExceptionDraft>): void => {
    setDrafts((current) => current.map((draft, i) => (i === index ? { ...draft, ...patch } : draft)));
  };
  const add = (kind: ExceptionDraft['kind']): void => {
    setDrafts((current) => [...current, { kind, name: '', unixSockets: false, writable: '' }]);
  };

  return (
    <SettingsSubpageView title={t('missionIsolation.dialog.title')} parent={t('missionIsolation.section')} onBack={() => { if (!busy) onBack(); }}>
      <p className="m-0 px-1 text-kit-ui text-kit-muted-foreground">
        {t(drafts.length === 0 ? 'missionIsolation.dialog.empty' : 'missionIsolation.dialog.description')}
      </p>
      {drafts.map((draft, index) => (
        <SettingsSection
          key={index}
          data-exception-row={index}
          title={t(`missionIsolation.dialog.kind.${draft.kind}`)}
          actions={
            <IconButton size="sm" icon={<Trash2 />} className="text-kit-muted-foreground"
              aria-label={t('missionIsolation.dialog.remove', { name: draft.name || '…' })}
              onClick={() => setDrafts((current) => current.filter((_, i) => i !== index))} />
          }
        >
          <SettingsRow variant="select" title={t(`missionIsolation.dialog.nameLabel.${draft.kind}`)} control={(p) => (
            <div className="w-56 max-w-full">
              <Input {...p} size="sm" value={draft.name} maxLength={128} spellCheck={false} autoFocus={draft.name === ''}
                placeholder={t(`missionIsolation.dialog.namePlaceholder.${draft.kind}`)}
                onChange={(event) => update(index, { name: event.target.value })} />
            </div>
          )} />
          <SettingsRow variant="switch" title={t('missionIsolation.dialog.sockets')}
            control={(p) => <Switch {...p} checked={draft.unixSockets} onCheckedChange={(checked) => update(index, { unixSockets: checked })} />} />
          <SettingsRow variant="stacked" title={t('missionIsolation.dialog.writable')} control={(p) => (
            <div>
              <Textarea {...p} rows={3} spellCheck={false} value={draft.writable}
                // code-font: one filesystem path per line, typed as the OS spells it
                className="font-mono"
                // i18n-exempt: sample filesystem path, spelled the same in every language
                placeholder="~/.npm"
                onChange={(event) => update(index, { writable: event.target.value })} />
            </div>
          )} />
        </SettingsSection>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={<Plus />} onClick={() => add('agent')}>{t('missionIsolation.dialog.addAgent')}</Button>
        <Button size="sm" icon={<Plus />} onClick={() => add('project')}>{t('missionIsolation.dialog.addProject')}</Button>
      </div>
      {problem && drafts.length > 0 && <p role="alert" className={`m-0 px-1 text-kit-small ${WARNING}`}>{problem}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={busy} onClick={onBack}>{t('missionIsolation.dialog.cancel')}</Button>
        <Button
          variant="primary" loading={busy} disabled={problem !== null}
          onClick={async () => {
            setBusy(true);
            try {
              await onSave(fromDrafts(drafts));
            } finally {
              setBusy(false);
            }
          }}
        >
          {t('missionIsolation.dialog.save')}
        </Button>
      </div>
    </SettingsSubpageView>
  );
}
