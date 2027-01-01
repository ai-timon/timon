'use client';

/**
 * One line of a missions list, the same on every surface: the widget, the
 * composer's short list, the Missions page, the pickers, the phone.
 *
 * `MissionRow` is a conversation with what it started folded under it,
 * `WorkLine` one of these works, `GroupLine` a group of missions. What a
 * conversation's line looks like belongs to the single slot `mission.row`; the
 * gestures around it (menu, drag, the works under it) stay with the host.
 */

import { createContext, useContext, useId, useMemo, useState, type DragEvent, type ReactElement, type ReactNode } from 'react';
import { ChevronDown, GitFork, MoreHorizontal, Pin, PinOff, Square, Target } from 'lucide-react';
import { ActiveAgentAvatar, type AgentIdentity } from '@/components/agent-avatar';
import { Button, IconButton } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { Count, ListRow, StatusDot, Tag, type Status } from '@/components/kit/display';
import { ProgressRing } from '@/components/kit/tracking';
import { MissionOriginIcon } from '@/components/mission-origin-icon';
import { t } from '@/lib/i18n';
import { formatDate, formatDateTime, formatTime } from '@/lib/intl';
import { dayOf, splitWorks, waitTarget, type ConversationSummary, type GroupWorkRow, type MissionGroupRow, type MissionWait, type WorkRow } from '@/lib/mission-list';
import { forkSourceOf } from '@/lib/mission-fork';
import { isMissionOrigin } from '@/lib/mission-origin';
import { missionDisplayTitle } from '@/lib/mission-title';
import { Slot, SlotSingle, useSlotEntries } from '@/lib/plugin-host/render';
import { MISSION_ROW_SLOT } from '@/lib/plugin-host/slots';
import { HumanFace, humanSpeaker } from './human-speaker';
import { MissionPinnedMark } from './mission-marks';
import { MissionRowProvider, useMissionRow, type MissionRowValue } from './mission-row-context';
import type { MissionSummary } from './chat-types';
import { useWorks } from './use-mission-list';

/** A mission that is not read as a conversation (the archive, an older daemon) has no `conversation`. */
export type ListedMission = MissionSummary & { project?: string | null; conversation?: ConversationSummary };

type Viewer = Parameters<typeof humanSpeaker>[1];

/** What a whole list shares between its lines. */
export type MissionRowHost = {
  identityOf: (name: string) => AgentIdentity;
  /** Whose agent a mission without a name runs. */
  agentId: string;
  currentMissionId: string | null;
  /** The conversation the open mission belongs to: its line is the selected one. */
  openConversationId: string | null;
  /** The open mission works, as its own stream says before any read does. */
  thinking?: boolean;
  /** The project the list is about: another one is named. */
  project: string | null;
  projectName: (slug: string) => string;
  showAvatar: boolean;
  viewer: Viewer;
  version: number;
  onPick: (missionId: string, actionId?: string | null) => void;
  /** `line`: the one to draw the name's field in; null when it does not show the mission's own name. */
  onMenu?: (mission: ListedMission, x: number, y: number, line: string | null) => void;
  onPin?: (mission: ListedMission, pin: boolean) => void;
  onStop?: (mission: ListedMission) => void;
  stopping?: string | null;
  onDragStart?: (event: DragEvent, mission: ListedMission, title: string) => void;
  /**
   * The line being renamed: it draws the field in place of its row. A line and
   * not a mission, which can stand both on top and in its group: the second
   * field would take the focus, and close both.
   */
  renaming?: { line: string; field: ReactNode } | null;
};

const MissionRowHostContext = createContext<MissionRowHost | null>(null);
export const MissionRowHostProvider = MissionRowHostContext.Provider;

function useHost(): MissionRowHost {
  const host = useContext(MissionRowHostContext);
  if (!host) throw new Error('a mission line needs a MissionRowHostProvider');
  return host;
}

/** What the product's own line draws beside the words: nodes a plugin has no use for. */
const ProductPartsContext = createContext<{ head: ReactNode; marks: ReactNode } | null>(null);

export function waitLabel(waits: readonly MissionWait[]): string {
  const kind = waits[0]?.kind ?? 'question';
  return t(`missionList.wait.${kind}`);
}

/** The hour today, the date before: a day's own section needs no date. */
function timeOf(at: number, dated: boolean): string {
  return dated && dayOf(at) !== dayOf(Date.now()) ? formatDate(at, { day: 'numeric', month: 'short' }) : formatTime(at);
}

function stateOf(mission: ListedMission, host: MissionRowHost): { state: MissionRowValue['state']; label: string | null } {
  const waits = mission.conversation?.waiting ?? [];
  if (waits.length > 0) return { state: 'waiting', label: waitLabel(waits) };
  if (!mission.conversation && mission.pending_action_at) return { state: 'waiting', label: t('missionList.wait.permission') };
  const working = mission.id === host.currentMissionId && host.thinking !== undefined ? host.thinking : mission.conversation ? mission.conversation.state === 'working' : mission.turn_active === true;
  if (working) return { state: 'working', label: t('missionRail.working') };
  return mission.conversation?.state === 'failed' ? { state: 'failed', label: t('missionList.failed') } : { state: 'idle', label: null };
}

export function MissionRow({ mission, group = null, dated = false, where = 'conversation', attention = false, earlier, flat = false }: {
  mission: ListedMission;
  /** The group to name on the line, when the list is not already under it. */
  group?: string | null;
  dated?: boolean;
  /** `data-` mark of the section the line stands in. */
  where?: string;
  /** In the section of what waits: opens where the answer is given. */
  attention?: boolean;
  /** Earlier runs of the same routine, folded under the latest. */
  earlier?: readonly ListedMission[];
  /** Nothing unfolds under it. */
  flat?: boolean;
}): ReactElement {
  const host = useHost();
  const selected = mission.id === (host.openConversationId ?? host.currentMissionId);
  const inWorks = selected && host.currentMissionId !== mission.id;
  const [unfolded, setUnfolded] = useState<boolean | null>(null);
  const works = flat || !mission.conversation ? 0 : mission.conversation.works.total;
  // The open mission is one of its works: never hidden by the fold.
  const open = unfolded ?? (inWorks && !attention);
  const panel = useId();
  const line = useId();
  const renaming = host.renaming?.line === line;
  const replaced = useSlotEntries(MISSION_ROW_SLOT).some((entry) => !entry.fallback);

  const title = missionDisplayTitle(mission, t('missionRail.emptyTitle'));
  const agentName = mission.agent_name ?? host.agentId;
  const identity = host.identityOf(agentName);
  const { state, label } = stateOf(mission, host);
  const at = mission.conversation?.last_activity_at ?? mission.last_event_at ?? mission.started_at;
  const project = mission.project && mission.project !== host.project ? host.projectName(mission.project) : null;
  const working = state === 'working' || (mission.conversation?.works.working ?? 0) > 0;
  const onPick = () => {
    const own = mission.conversation?.waiting.find((wait) => wait.mission_id === mission.id);
    const target = attention && mission.conversation ? waitTarget(mission.conversation.waiting, mission.id)
      : { id: mission.id, action: own?.action_id ?? mission.pending_action_id ?? null };
    host.onPick(target.id, target.action);
  };
  const value: MissionRowValue = {
    id: mission.id, title, agent: { name: agentName, label: identity.label }, project, group,
    state, stateLabel: label, time: timeOf(at, dated), at, selected,
    pinned: mission.pinned_at != null, archived: mission.archived === true,
    works: mission.conversation?.works ?? NO_WORKS, open: onPick,
  };

  return (
    <div data-mission-group={earlier?.length || works ? mission.id : undefined}>
      <div
        data-mission-row={mission.id}
        data-mission-section={where}
        data-mission-state={state}
        className={cn('group/mission relative isolate', selected && !attention && 'sticky bottom-0 top-0 z-10 rounded-kit-item bg-card')}
        onContextMenu={host.onMenu && ((event) => { event.preventDefault(); host.onMenu?.(mission, event.clientX, event.clientY, line); })}
        draggable={host.onDragStart !== undefined && !renaming}
        onDragStart={host.onDragStart && ((event) => host.onDragStart?.(event, mission, title))}
      >
        {renaming ? host.renaming?.field : (
          <>
            <MissionRowProvider value={value}>
              <ProductPartsContext.Provider value={{
                head: host.showAvatar ? <ActiveAgentAvatar identity={identity} state={working ? 'thinking' : 'idle'} size="md" /> : undefined,
                marks: <Marks mission={mission} viewer={host.viewer} />,
              }}>
                {replaced ? <SlotSingle name={MISSION_ROW_SLOT} /> : <ProductMissionRow />}
              </ProductPartsContext.Provider>
            </MissionRowProvider>
            <RowActions mission={mission} line={line} />
          </>
        )}
      </div>
      {works > 0 && (
        <Fold open={open} controls={panel} onToggle={() => setUnfolded(!open)} label={worksLabel(mission.conversation!.works)} avatar={host.showAvatar} />
      )}
      {earlier && earlier.length > 0 && (
        <Fold open={unfolded === true} controls={panel} onToggle={() => setUnfolded(unfolded !== true)} label={t('missionList.earlierRuns', { count: earlier.length })} avatar={host.showAvatar} />
      )}
      {works > 0 && open && <Works id={panel} mission={mission} />}
      {earlier && earlier.length > 0 && unfolded === true && (
        <div id={panel} className={PANEL}>{earlier.map((run) => <MissionRow key={run.id} mission={run} dated flat where={where} />)}</div>
      )}
    </div>
  );
}

const NO_WORKS = { total: 0, waiting: 0, working: 0, failed: 0 };
const DOT: Record<MissionRowValue['state'], Status> = { waiting: 'waiting', working: 'working', failed: 'blocked', idle: 'idle' };
const PANEL = 'mb-1 rounded-kit-card bg-kit-surface-1 p-1';

/** The product's line, the fallback of `mission.row`. */
export function ProductMissionRow(): ReactElement | null {
  const row = useMissionRow();
  const parts = useContext(ProductPartsContext);
  if (!row) return null;
  const words = [row.group, row.stateLabel && row.group ? null : row.agent.label, row.project].filter(Boolean).join(' · ');
  return (
    <ListRow
      title={row.title.slice(0, 200)}
      titleLines={2}
      head={parts?.head}
      variant={row.selected ? 'selected' : 'default'}
      status={row.stateLabel ? <StatusDot state={DOT[row.state]} label={row.stateLabel} /> : row.archived ? <Tag family="sand" label={t('missionSearch.archived')} className="px-2" /> : undefined}
      subtitle={<span className="flex min-w-0 items-center gap-1.5">{parts?.marks}<span className="truncate">{words}</span></span>}
      time={<span title={formatDateTime(row.at)} suppressHydrationWarning>{row.time}</span>}
      onClick={row.open}
      className="px-2"
    />
  );
}

/** What is not in words: pinned, started by something else, forked, somebody else's. */
function Marks({ mission, viewer }: { mission: ListedMission; viewer: Viewer }): ReactElement {
  const fork = forkSourceOf(mission);
  const forkLabel = fork && (fork.title ? t('missionRail.forkedFrom', { title: fork.title }) : t('missionRail.forkedFromHidden'));
  const owner = mission.owner && viewer && mission.owner.id !== viewer.id ? humanSpeaker(mission.owner, viewer) : null;
  return (
    <>
      {mission.pinned_at != null && <MissionPinnedMark />}
      {owner && (
        <span className="inline-flex shrink-0" title={t('missionOrigin.ownedBy', { name: owner.name })} data-mission-owner={mission.owner?.id}>
          <HumanFace speaker={owner} className="size-3.5 rounded-full bg-primary/15 text-[7px] font-semibold text-primary" />
          <span className="sr-only">{owner.name}</span>
        </span>
      )}
      {isMissionOrigin(mission.origin) && mission.origin !== 'user' && <MissionOriginIcon origin={mission.origin} />}
      {fork && forkLabel && (
        <span role="img" aria-label={forkLabel} title={forkLabel} data-forked-from={fork.id} className="inline-flex shrink-0"><GitFork aria-hidden className="size-3" /></span>
      )}
    </>
  );
}

/** On the pointer or the focus; a finger has the menu alone, always there. */
function RowActions({ mission, line }: { mission: ListedMission; line: string }): ReactElement | null {
  const host = useHost();
  const stop = host.onStop && mission.running;
  const pinned = mission.pinned_at != null;
  return (
    <div className="absolute bottom-1 end-1 flex items-center gap-0.5">
      {(host.onMenu || stop) && (
        <span className={cn(
          'flex items-center rounded-kit-control bg-kit-surface-4 opacity-0 transition-opacity focus-within:opacity-100 group-hover/mission:opacity-100',
          'kit-coarse:bg-transparent kit-coarse:opacity-100',
        )}>
          {stop && (
            <IconButton size="sm" aria-label={t('missionRail.kill')} loading={host.stopping === mission.id} icon={<Square className="fill-current" />}
              className="text-kit-destructive kit-coarse:hidden" onClick={() => host.onStop?.(mission)} />
          )}
          {host.onPin && !mission.archived && (
            <IconButton size="sm" aria-label={t(pinned ? 'missionRail.unpin' : 'missionRail.pin')} icon={pinned ? <PinOff /> : <Pin />}
              className="kit-coarse:hidden" onClick={() => host.onPin?.(mission, !pinned)} />
          )}
          {host.onMenu && (
            <IconButton size="sm" aria-label={t('missionList.more')} aria-haspopup="menu" icon={<MoreHorizontal />} onClick={(event) => {
              const box = event.currentTarget.getBoundingClientRect();
              host.onMenu?.(mission, box.left, box.bottom + 4, line);
            }} />
          )}
        </span>
      )}
      <Slot name="mission.card.action" />
    </div>
  );
}

export function worksLabel({ total, waiting, working, failed }: ConversationSummary['works']): string {
  if (total === 1 && working === 1) return t('missionList.oneWorking');
  return [
    t('missionList.works', { count: total }),
    waiting > 0 && t('missionList.toSee', { count: waiting }),
    working > 0 && t('missionList.inProgress', { count: working }),
    failed > 0 && t('missionList.failedCount', { count: failed }),
  ].filter(Boolean).join(' · ');
}

function Fold({ open, controls, onToggle, label, avatar }: { open: boolean; controls: string; onToggle: () => void; label: string; avatar: boolean }): ReactElement {
  return (
    <div className={avatar ? 'ps-10' : undefined}>
      <Button variant="ghost" size="sm" aria-expanded={open} aria-controls={open ? controls : undefined} onClick={onToggle} data-mission-works-toggle=""
        className="-mt-1 mb-1 justify-start px-2 text-kit-small font-medium tabular-nums"
        icon={<ChevronDown className={cn('motion-safe:transition-transform', !open && '-rotate-90')} />}>
        {label}
      </Button>
    </div>
  );
}

function Works({ id, mission }: { id: string; mission: ListedMission }): ReactElement {
  const host = useHost();
  const { works, failed } = useWorks(mission.id, true, host.version);
  return (
    <div id={id} className={PANEL} aria-busy={works === null && !failed}>
      {works ? <WorkList works={works} home={mission.project ?? host.project} />
        : <p className="px-3 py-2 text-kit-small text-kit-muted-foreground" role="status">{t(failed ? 'missionList.worksFailed' : 'missionList.worksLoading')}</p>}
    </div>
  );
}

/** What is not finished, then the finished ones behind one click, unless they are all there is. */
export function WorkList({ works, home }: { works: readonly (WorkRow | GroupWorkRow)[]; home: string | null }): ReactElement {
  const host = useHost();
  const [all, setAll] = useState(false);
  const { open, finished } = splitWorks(works);
  const current = finished.some((work) => work.missions.some((run) => run.id === host.currentMissionId));
  const shown = all || open.length === 0 || current;
  return (
    <>
      {open.map((work) => <WorkLine key={work.id} work={work} home={home} />)}
      {shown ? finished.map((work) => <WorkLine key={work.id} work={work} home={home} />)
        : finished.length > 0 && <Button variant="ghost" size="sm" className="px-2" onClick={() => setAll(true)}>{t('missionList.finished', { count: finished.length })}</Button>}
    </>
  );
}

const WORK_STATUS: Record<WorkRow['state'], Status> = { waiting: 'waiting', working: 'working', failed: 'blocked', done: 'done' };
const STEPS = ['code', 'review', 'merge', 'doc', 'research'] as const;

function workLabel(work: WorkRow): string {
  if (work.state === 'waiting') return waitLabel(work.waiting);
  if (work.state === 'failed') return t('missionList.failed');
  if (work.state === 'done') return t('missionList.done');
  const step = STEPS.find((type) => type === work.step?.type);
  if (!step) return t('missionRail.working');
  const name = t(`missionList.step.${step}`);
  return work.step && work.step.iteration > 1 ? t('missionList.round', { step: name, round: work.step.iteration }) : name;
}

/** A task with all its steps, or a delegated mission: one line, whatever it took. */
export function WorkLine({ work, home, attention = false, group }: {
  work: WorkRow | GroupWorkRow;
  home: string | null;
  attention?: boolean;
  group?: string | null;
}): ReactElement {
  const host = useHost();
  const mission = work.mission;
  const target = work.state === 'waiting' && mission ? waitTarget(work.waiting, mission.id) : mission && { id: mission.id, action: mission.pending_action_id ?? null };
  const agent = mission?.agent_name ? host.identityOf(mission.agent_name).label : null;
  const project = work.project && work.project !== home ? host.projectName(work.project) : null;
  const from = 'conversation_title' in work ? work.conversation_title : null;
  const current = work.missions.some((run) => run.id === host.currentMissionId);
  const line = useId();
  // A work is named after its task, or after the mission that started it: the
  // new name of any other of its missions would show nowhere here.
  const named = work.kind === 'mission' && mission?.id === work.id ? line : null;
  if (host.renaming?.line === line) return <div data-mission-work={work.id} className="relative">{host.renaming.field}</div>;
  return (
    <div data-mission-work={work.id} data-mission-state={work.state} className="relative"
      onContextMenu={host.onMenu && mission ? (event) => { event.preventDefault(); event.stopPropagation(); host.onMenu?.({ ...mission, project: work.project }, event.clientX, event.clientY, named); } : undefined}>
      <ListRow
        level={attention ? 1 : 2}
        titleLines={2}
        title={(work.title ?? (mission ? missionDisplayTitle(mission, t('missionRail.emptyTitle')) : t('missionRail.emptyTitle'))).slice(0, 200)}
        head={attention && host.showAvatar && mission?.agent_name ? <ActiveAgentAvatar identity={host.identityOf(mission.agent_name)} state="idle" size="md" /> : undefined}
        variant={current ? 'selected' : 'default'}
        status={<StatusDot state={WORK_STATUS[work.state]} label={workLabel(work)} />}
        subtitle={[group, agent, project, from && t('missionList.startedFrom', { title: from })].filter(Boolean).join(' · ') || undefined}
        time={timeOf(work.last_activity_at, true)}
        disabled={!target}
        onClick={target ? () => host.onPick(target.id, target.action) : undefined}
        className="px-2"
      />
    </div>
  );
}

/** A group of missions: how far it is, what comes next, how many wait inside. */
export function GroupLine({ group, open, onToggle, controls }: { group: MissionGroupRow; open: boolean; onToggle: () => void; controls: string }): ReactElement {
  const { progress } = group;
  const steps = progress && t('missionList.steps', { done: progress.done, total: progress.total });
  const text = [steps, group.note].filter(Boolean).join(' · ');
  const ring = useMemo(() => progress && (progress.percent ?? (progress.total ? (progress.done / progress.total) * 100 : 0)), [progress]);
  return (
    <ListRow
      title={group.title}
      titleLines={2}
      head={ring == null ? <span className="grid place-items-center text-kit-muted-foreground"><Target className="size-5" strokeWidth={1.75} /></span>
        : <ProgressRing label={group.title} value={ring} valueText={steps ?? undefined} />}
      subtitle={text || undefined}
      subtitleLines={2}
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      data-mission-folder={group.id}
      onClick={onToggle}
      className="px-2"
      time={(
        <span className="flex items-center gap-1.5">
          {group.waiting.length > 0 && (
            <Count value={group.waiting.length} attention title={t('missionList.toSee', { count: group.waiting.length })} aria-label={t('missionList.toSee', { count: group.waiting.length })} />
          )}
          <ChevronDown aria-hidden="true" className={cn('size-4 text-kit-muted-foreground motion-safe:transition-transform', !open && '-rotate-90')} />
        </span>
      )}
    />
  );
}
