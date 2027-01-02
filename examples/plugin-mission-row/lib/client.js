import React from 'react'
import { useMissionRow } from '@timon/ui'

/**
 * A replacement of the line of a conversation, in every list of missions: the
 * Missions widget and page, the composer's popup, the cockpit, the phone.
 *
 * `mission.row` is a `single` slot declared at boot, whose default occupant is
 * the product's line (`fallback`). Registering here claims every line at once;
 * removing the plugin gives the product's lines back.
 *
 * The component receives no props: it reads its conversation with
 * `useMissionRow()`. What a replacement must respect:
 *   - one button that calls `open`: the list knows which mission and which
 *     question it opens;
 *   - `stateLabel` in words, never a colour alone: it says what waits;
 *   - no second menu: the list draws its own actions over the end of the line,
 *     and folds the works under it.
 */
function PlainMissionRow() {
  const row = useMissionRow()
  if (!row) return null
  const words = [row.stateLabel, row.group, row.agent.label, row.project].filter(Boolean).join(' · ')
  return React.createElement('button', {
    type: 'button',
    onClick: row.open,
    'aria-current': row.selected ? 'true' : undefined,
    'data-plain-mission-row': row.state,
    className: `flex w-full flex-col gap-0.5 rounded-md px-2 py-2 text-left hover:bg-muted ${row.selected ? 'bg-muted' : ''}`,
  },
  React.createElement('span', { className: 'flex w-full items-baseline gap-2 text-[13px] font-semibold text-foreground' },
    React.createElement('span', { className: 'min-w-0 flex-1 truncate' }, row.title),
    React.createElement('span', { className: 'shrink-0 text-[11px] font-normal tabular-nums text-muted-foreground' }, row.time)),
  React.createElement('span', { className: `w-full truncate text-[11.5px] ${row.state === 'waiting' ? 'text-warning' : 'text-muted-foreground'}` }, words))
}

/** @param {import('@timon-ai/sdk').ClientContext} ctx */
export function apply(ctx) {
  return ctx.slots.register({ slot: 'mission.row' }, PlainMissionRow)
}
