'use client';

/** Settings › Missions › Capacity: how much of this machine the missions may take, by day and by night. */
import type { ReactElement } from 'react';
import { Moon, Sun, type LucideIcon } from 'lucide-react';
import { t } from '@/lib/i18n';
import { ResourceMemoryPresetRow, useResourceMemory } from '@/plugins-client/settings/resource-memory-presets';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { KeyPairRow, KeyRow, KeySection, otherKeys, TechnicalRows, useKeyRows, type NumberShape } from '../settings-key-rows';

const HOURS = ['TIMON_DAY_START_HOUR', 'TIMON_DAY_END_HOUR'] as const;
/** By day, then by night. The first two at night are the general ceilings, which the day only lowers. */
const CEILINGS = [
  { name: 'live', ids: ['TIMON_DAY_MAX_LIVE_MISSIONS', 'TIMON_MAX_LIVE_MISSIONS'] },
  { name: 'parallel', ids: ['TIMON_DAY_MAX_PARALLEL', 'TIMON_MAX_PARALLEL'] },
  { name: 'cpu', ids: ['TIMON_DAY_CPU_QUOTA_PCT', 'TIMON_NIGHT_CPU_QUOTA_PCT'] },
  { name: 'memory', ids: ['TIMON_DAY_MEM_MAX_GB', 'TIMON_NIGHT_MEM_MAX_GB'] },
  { name: 'nice', ids: ['TIMON_DAY_NICE', 'TIMON_NIGHT_NICE'] },
] as const;
const IONICE = ['TIMON_DAY_IONICE_CLASS', 'TIMON_NIGHT_IONICE_CLASS'] as const;
const SAFEGUARDS = ['TIMON_RESOURCE_GUARD_ENABLED', 'TIMON_MISSION_MEM_MAX_GB', 'TIMON_DISK_MIN_FREE_MB'] as const;
const TECHNICAL = ['TIMON_HARD_MAX_LIVE_MISSIONS', 'TIMON_LOAD_THRESHOLD', 'DISPATCHER_INTERVAL_MS', 'TIMON_PRIORITY_WAIT_ALERT_MS', 'TIMON_RESOURCE_WATCH_MS'] as const;
const CEILING_KEYS: readonly string[] = CEILINGS.flatMap(({ ids }) => ids);
const PLACED: readonly string[] = [...HOURS, ...CEILING_KEYS, ...IONICE, ...SAFEGUARDS, ...TECHNICAL];

export function CapacityPage(): ReactElement {
  const { rows } = useKeyRows();
  const memory = useResourceMemory();
  const dayNight = [t('settingsPages.capacity.day'), t('settingsPages.capacity.night')] as const;
  const seconds = { scale: 1000, unit: t('settingsPages.unit.seconds') };
  const shapes: Partial<Record<string, NumberShape>> = {
    TIMON_DISK_MIN_FREE_MB: { scale: 1024, unit: t('settingsPages.unit.gb') },
    TIMON_HARD_MAX_LIVE_MISSIONS: { zero: { label: t('settingsPages.capacity.automatic'), start: 2 * Number(rows.get('TIMON_MAX_LIVE_MISSIONS')?.value ?? 12) } },
    DISPATCHER_INTERVAL_MS: seconds,
    TIMON_PRIORITY_WAIT_ALERT_MS: { scale: 60_000, unit: t('settingsPages.unit.minutes') },
    TIMON_RESOURCE_WATCH_MS: seconds,
  };
  const others = otherKeys(rows, PLACED);
  const hours = HOURS.some((key) => rows.has(key));
  return (
    <>
      {(memory || hours) && (
        <SettingsSection title={t('settingsPages.capacity.preset')}>
          {memory && <ResourceMemoryPresetRow />}
          {hours && <KeyPairRow title={t('settingsPages.capacity.daytime')} description={t('settingsPages.capacity.daytimeHint')} ids={HOURS}
            labels={[t('settingsPages.capacity.from'), t('settingsPages.capacity.to')]} between="range" />}
        </SettingsSection>
      )}
      <div className="[container-type:inline-size]">
        <KeySection keys={CEILING_KEYS} title={t('settingsPages.capacity.ceilings')} actions={<Columns labels={dayNight} />}>
          {CEILINGS.map(({ name, ids }) => (
            <KeyPairRow key={name} title={t(`settingsPages.capacity.${name}`)} description={t(`settingsPages.capacity.${name}Hint`)} ids={ids} labels={dayNight} between="columns" />
          ))}
        </KeySection>
      </div>
      <KeySection keys={SAFEGUARDS} title={t('settingsPages.capacity.safeguards')}>
        {SAFEGUARDS.map((key) => <KeyRow key={key} id={key} shape={shapes[key]} />)}
      </KeySection>
      <TechnicalRows keys={[...IONICE, ...TECHNICAL, ...others]}>
        <KeyPairRow title={t('settingsPages.capacity.ionice')} description={t('settingsPages.capacity.ioniceHint')} ids={IONICE} labels={dayNight} between="columns" />
        {[...TECHNICAL, ...others].map((key) => <KeyRow key={key} id={key} shape={shapes[key]} />)}
      </TechnicalRows>
    </>
  );
}

/** Over the two fields of each row, while they stand side by side with their label. */
function Columns({ labels }: { labels: readonly [string, string] }): ReactElement {
  const columns: readonly [LucideIcon, string][] = [[Sun, labels[0]], [Moon, labels[1]]];
  return (
    <div aria-hidden className="me-4 hidden gap-2 text-kit-small text-kit-muted-foreground [@container(min-width:370px)]:flex">
      {columns.map(([Icon, label]) => <span key={label} className="flex w-24 items-center justify-center gap-1.5"><Icon strokeWidth={1.75} className="size-kit-icon-size-sm" />{label}</span>)}
    </div>
  );
}
