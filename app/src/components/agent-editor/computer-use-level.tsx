'use client';

/**
 * What an agent may do with the computer: off, read, or read and write, every application at once.
 *
 * One row, one choice: nothing is allowed application by application and nothing is asked while the agent
 * works, so the level says it all, and the warning under it says what the chosen level opens. Only a person
 * changes it: the daemon refuses the field to every token.
 */
import React from 'react';
import { TriangleAlert } from 'lucide-react';
import { ProviderSettingRow } from '@/components/provider-page/provider-section';
import { SegmentedChoice } from '@/components/settings/row-controls';
import { COMPUTER_USE_LEVELS, type ComputerUseLevel } from '@/lib/computer-use';
import { t } from '@/lib/i18n';

const LABELS: Record<ComputerUseLevel, string> = {
  off: 'editPage.computerLevelOff', read: 'editPage.computerLevelRead', write: 'editPage.computerLevelWrite',
};
const STATUS: Record<ComputerUseLevel, string> = {
  off: 'editPage.computerLevelOffStatus', read: 'editPage.computerLevelReadStatus', write: 'editPage.computerLevelWriteStatus',
};

/** The level's name, as the choice, the proposal card and the journal write it. */
export const computerUseLevelLabel = (level: ComputerUseLevel): string => t(LABELS[level]);

export function ComputerUseLevelRow({ value, onChange, shared = false }: {
  value: ComputerUseLevel;
  onChange: (next: ComputerUseLevel) => void;
  /** The agent drives a computer shared by another machine: its owner's list applies on top of the level. */
  shared?: boolean;
}): React.ReactElement {
  return (
    <>
      <div className="rounded-xl bg-panel p-1">
        <ProviderSettingRow
          data-computer-use-level={value}
          title={t('editPage.computerLevel')}
          status={t(STATUS[value])}
          action={(
            <SegmentedChoice
              name="computer-use-level"
              label={t('editPage.computerLevel')}
              options={COMPUTER_USE_LEVELS.map((id) => ({ id, label: computerUseLevelLabel(id) }))}
              value={value}
              onChoose={onChange}
            />
          )}
        />
      </div>
      {value !== 'off' && (
        <p
          role="note"
          data-computer-use-warning={value}
          className="mt-2 flex items-start gap-1.5 rounded-md bg-warning/10 px-2.5 py-2 text-[12px] text-warning"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{t(value === 'write' ? 'editPage.computerLevelWriteWarning' : 'editPage.computerLevelReadWarning')}</span>
        </p>
      )}
      {value !== 'off' && shared && (
        <p className="mt-2 text-[11.5px] text-muted-foreground" data-computer-use-shared-note>{t('editPage.computerLevelShared')}</p>
      )}
    </>
  );
}
