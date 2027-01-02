'use client';

/** Settings › Memory › Night work: the three jobs the daemon runs while nobody is at the machine, each with its own page. */
import { useState, type ReactElement, type ReactNode } from 'react';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { Breadcrumb } from '@/components/provider-page/provider-page';
import { agentLabel } from '@/lib/agent-display-name-rule';
import { useAgents } from '@/lib/installed-agents';
import { t } from '@/lib/i18n';
import { KeyRow, KeySection, KeySelectRow, KeySwitch, otherKeys, TechnicalRows, useKeyRows, type NumberShape } from '../settings-key-rows';

type JobId = 'synthesis' | 'scoring' | 'dreaming';
type Job = {
  id: JobId;
  /** What every job has: a switch, a model, an agent, an hour, and how long it may start. */
  prefix: string;
  /** The settings of its own, under the title `settingsPages.night.<title>`. */
  own: { title: 'volume' | 'frequency' | 'exploration'; keys: readonly string[] };
  technical: readonly string[];
};

const JOBS: readonly Job[] = [
  {
    id: 'synthesis', prefix: 'TIMON_MEMORY_SYNTH',
    own: { title: 'volume', keys: ['TIMON_MEMORY_SYNTH_MIN_FACTS', 'TIMON_MEMORY_SYNTH_MAX_FACTS'] },
    technical: ['TIMON_MEMORY_SYNTH_SPACING_MS'],
  },
  {
    id: 'scoring', prefix: 'TIMON_SCORE',
    own: { title: 'frequency', keys: ['TIMON_SCORE_STALE_DAYS'] },
    technical: ['TIMON_SCORE_SPACING_MS'],
  },
  {
    id: 'dreaming', prefix: 'TIMON_DREAM',
    own: { title: 'exploration', keys: ['TIMON_DREAM_IMPROVE_TOP_N', 'TIMON_DREAM_IMPROVE_PER_PROJECT', 'TIMON_DREAM_OPP_MAX', 'TIMON_DREAM_MIN_PRIORITY', 'TIMON_DREAM_DEDUP_DAYS'] },
    technical: ['TIMON_DREAM_SPACING_MS', 'TIMON_DREAM_IMPROVE_TIMEOUT_MS', 'TIMON_DREAM_OPP_TIMEOUT_MS'],
  },
];
const COMMON = ['ENABLED', 'MODEL', 'AGENT', 'HOUR', 'WINDOW_H'] as const;

const commonKeys = (job: Job): string[] => COMMON.map((name) => `${job.prefix}_${name}`);
const keysOf = (job: Job): string[] => [...commonKeys(job), ...job.own.keys, ...job.technical];
const PLACED = JOBS.flatMap(keysOf);

export function NightPage({ grafts }: { grafts: ReactNode }): ReactElement {
  const { rows, highlighted } = useKeyRows();
  const [opened, setOpened] = useState<JobId | null>(null);
  // A search leads to one setting: the page of its job opens with it.
  const [sought, setSought] = useState<string | null>(null);
  if (highlighted !== sought) {
    setSought(highlighted);
    const job = highlighted === null ? undefined : JOBS.find((candidate) => keysOf(candidate).includes(highlighted));
    if (job) setOpened(job.id);
  }
  // A job whose plugin is off has no setting here, hence no row.
  const jobs = JOBS.filter((job) => keysOf(job).some((key) => rows.has(key)));
  const job = jobs.find(({ id }) => id === opened);
  if (job) return <JobPage job={job} onBack={() => setOpened(null)} />;
  return (
    <>
      {jobs.length > 0 && (
        <SettingsSection>
          {jobs.map((one) => {
            const title = t(`settingsPages.night.${one.id}`);
            const hour = rows.get(`${one.prefix}_HOUR`);
            const model = rows.get(`${one.prefix}_MODEL`);
            return (
              <SettingsRow key={one.id} variant="link" title={title} onOpen={() => setOpened(one.id)}
                description={[hour && t('settingsPages.night.at', { hour: String(hour.value) }), model && String(model.value)].filter(Boolean).join(' · ')}
                control={() => <KeySwitch id={`${one.prefix}_ENABLED`} label={title} className="z-10" />} />
            );
          })}
        </SettingsSection>
      )}
      {grafts}
      <TechnicalRows keys={otherKeys(rows, PLACED)} />
    </>
  );
}

function JobPage({ job, onBack }: { job: Job; onBack: () => void }): ReactElement {
  const [enabled, model, agent, hour, windowHours] = commonKeys(job) as [string, string, string, string, string];
  const agents = useAgents();
  const seconds: NumberShape = { scale: 1000, unit: t('settingsPages.unit.seconds') };
  const minutes: NumberShape = { scale: 60_000, unit: t('settingsPages.unit.minutes') };
  const shapes: Partial<Record<string, NumberShape>> = {
    TIMON_MEMORY_SYNTH_SPACING_MS: seconds,
    TIMON_SCORE_SPACING_MS: seconds,
    TIMON_DREAM_SPACING_MS: seconds,
    TIMON_DREAM_IMPROVE_TIMEOUT_MS: minutes,
    TIMON_DREAM_OPP_TIMEOUT_MS: minutes,
    TIMON_DREAM_OPP_MAX: { zero: { label: t('settingsPages.night.none'), start: 3 } },
  };
  const named = (key: string) => <KeyRow key={key} id={key} shape={shapes[key]} />;
  return (
    <div className="flex flex-col gap-5">
      <Breadcrumb root={t('settingsDialog.tab.memory.night')} name={t(`settingsPages.night.${job.id}`)} onBack={onBack} />
      <KeySection keys={[enabled]}>
        <KeyRow id={enabled} title={t(`settingsPages.night.${job.id}Enabled`)} description={t(`settingsPages.night.${job.id}Hint`)} />
      </KeySection>
      <KeySection keys={[model, agent, hour, windowHours]} title={t('settingsPages.night.whoWhen')}>
        <KeyRow id={model} title={t('settingsPages.night.model')} description={t('settingsPages.night.modelHint')} />
        <KeySelectRow id={agent} title={t('settingsPages.night.agent')} description={t('settingsPages.night.agentHint')}
          options={[
            // Only the dreams fall back on the main agent when nobody is named.
            ...(job.id === 'dreaming' ? [{ value: '', label: t('settingsPages.night.mainAgent') }] : []),
            ...agents.filter((candidate) => !candidate.ephemeral).map((candidate) => ({ value: candidate.name, label: agentLabel(candidate) })),
          ]} />
        <KeyRow id={hour} title={t('settingsPages.night.hour')} description={t('settingsPages.night.hourHint')} />
        <KeyRow id={windowHours} title={t('settingsPages.night.window')} description={t('settingsPages.night.windowHint')} />
      </KeySection>
      <KeySection keys={job.own.keys} title={t(`settingsPages.night.${job.own.title}`)}>{job.own.keys.map(named)}</KeySection>
      <TechnicalRows keys={job.technical}>{job.technical.map(named)}</TechnicalRows>
    </div>
  );
}
