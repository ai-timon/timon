'use client';

/**
 * One line of a missions list, the same on every surface: the widget, the
 * composer's short list, the Missions page, the pickers, the phone.
 *
 * `MissionRow` is a conversation with what it started folded under it,
 * `WorkLine` one of these works, `GroupLine` a group of missions. What a
 * conversation's line looks like belongs to the single slot `mission.row`; the
 * gestures around it (menu, drag, the works under it) stay with the host.
 *
 * A line writes its title, its time, and only what is out of the ordinary. Who
 * runs it, where and how it started is read on its avatar.
 */

import { createContext, useContext, useId, useState, type ComponentProps, type DragEvent, type ReactElement, type ReactNode } from 'react';
import { MoreHorizontal, Pin, PinOff, Square } from 'lucide-react';
import { ActiveAgentAvatar, type AgentIdentity } from '@/components/agent-avatar';
import { Button, IconButton } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { Count } from '@/components/kit/display';
import { ProgressRing } from '@/components/kit/tracking';
import { t } from '@/lib/i18n';
import { formatDateTime } from '@/lib/intl';
import { runLabel, timeLabel } from '@/lib/mission-dates';
import { splitWorks, waitTarget, type ConversationSummary, type GroupWorkRow, type MissionGroupRow, type MissionWait, type WorkRow } from '@/lib/mission-list';
import { forkSourceOf } from '@/lib/mission-fork';
import { isMissionOrigin } from '@/lib/mission-origin';
import { missionDisplayTitle } from '@/lib/mission-title';
import { Slot, SlotSingle, useSlotEntries } from '@/lib/plugin-host/render';
import { MISSION_ROW_SLOT } from '@/lib/plugin-host/slots';
import { humanSpeaker } from './human-speaker';
import { Branch, Chevron, LineFold, MissionLine, Tone, Tree, useInTree, type LineTone } from './mission-line';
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

/** What only the product's own line draws: a plugin has the same facts in `useMissionRow()`. */
type ProductParts = {
  head: ReactNode;
  about: string;
  /** Pinned, where no heading says it. */
  pinned: boolean;
  fold: ReactNode;
  nested: boolean;
};
const ProductPartsContext = createContext<ProductParts | null>(null);

export function waitLabel(waits: readonly MissionWait[]): string {
  const kind = waits[0]?.kind ?? 'question';
  return t(`missionList.wait.${kind}`);
}

function stateOf(mission: ListedMission, host: MissionRowHost): { state: MissionRowValue['state']; label: string | null } {
  const waits = mission.conversation?.waiting ?? [];
  if (waits.length > 0) return { state: 'waiting', label: waitLabel(waits) };
  if (!mission.conversation && mission.pending_action_at) return { state: 'waiting', label: t('missionList.wait.permission') };
  const working = mission.id === host.currentMissionId && host.thinking !== undefined ? host.thinking : mission.conversation ? mission.conversation.state === 'working' : mission.turn_active === true;
  if (working) return { state: 'working', label: t('missionRail.working') };
  return mission.conversation?.state === 'failed' ? { state: 'failed', label: t('missionList.failed') } : { state: 'idle', label: null };
}

/** What is not written on the line: who runs it, where, who started it, what it was forked from. */
function aboutMission(mission: ListedMission, { agent, project, group, viewer }: { agent: string; project: string | null; group: string | null; viewer: Viewer }): string {
  const fork = forkSourceOf(mission);
  const owner = mission.owner && viewer && mission.owner.id !== viewer.id ? humanSpeaker(mission.owner, viewer) : null;
  return [
    agent, project, group,
    owner && t('missionOrigin.ownedBy', { name: owner.name }),
    isMissionOrigin(mission.origin) && mission.origin !== 'user' && t('missionOrigin.startedBy', { origin: t(`missionOrigin.${mission.origin}`) }),
    fork && (fork.title ? t('missionRail.forkedFrom', { title: fork.title }) : t('missionRail.forkedFromHidden')),
  ].filter(Boolean).join(' · ');
}

export function MissionRow({ mission, group = null, dated = false, where = 'conversation', attention = false, runs, run = false, flat = false }: {
  mission: ListedMission;
  /** The group to name, when the list is not already under it. */
  group?: string | null;
  dated?: boolean;
  /** `data-` mark of the section the line stands in. */
  where?: string;
  /** In the section of what waits: opens where the answer is given. */
  attention?: boolean;
  /** Every run of the same routine, this latest one included, folded under it. */
  runs?: readonly ListedMission[];
  /** One of these runs: they share a title, its date tells it apart. */
  run?: boolean;
  /** Nothing unfolds under it. */
  flat?: boolean;
}): ReactElement {
  const host = useHost();
  const openId = host.openConversationId ?? host.currentMissionId;
  const selected = mission.id === openId;
  const inWorks = selected && host.currentMissionId !== mission.id;
  const inRuns = !selected && runs?.some((one) => one.id === openId) === true;
  const [unfolded, setUnfolded] = useState<boolean | null>(null);
  // A routine unfolds on its runs, each with its own works.
  const works = flat || runs || !mission.conversation ? 0 : mission.conversation.works.total;
  // The open mission is one of its works, or of its runs: never hidden by the fold.
  const open = unfolded ?? ((inWorks && !attention) || inRuns);
  const panel = useId();
  const line = useId();
  const renaming = host.renaming?.line === line;
  const replaced = useSlotEntries(MISSION_ROW_SLOT).some((entry) => !entry.fallback);
  const branch = useInTree();
  // A plugin's line says nothing of where its head is.
  const reach = replaced ? 'none' : 'two-lines';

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
    id: mission.id, title: run ? runLabel(at) : title, agent: { name: agentName, label: identity.label }, project, group,
    state, stateLabel: label, time: run ? '' : timeLabel(at, dated), at, selected,
    pinned: mission.pinned_at != null, archived: mission.archived === true,
    works: mission.conversation?.works ?? NO_WORKS, open: onPick,
  };
  const fold = works > 0 || runs ? (
    <LineFold open={open} controls={panel} onToggle={() => setUnfolded(!open)}>
      {runs ? t('missionList.runs', { count: runs.length }) : <WorksLabel works={mission.conversation!.works} />}
    </LineFold>
  ) : null;

  return (
    <div data-mission-group={fold ? mission.id : undefined}>
      <div
        data-mission-row={mission.id}
        data-mission-section={where}
        data-mission-state={state}
        className={cn('group/mission relative isolate flex min-w-0 items-center', selected && !attention && !run && 'sticky bottom-0 top-0 z-10 rounded-kit-item bg-card')}
        onContextMenu={host.onMenu && ((event) => { event.preventDefault(); host.onMenu?.(mission, event.clientX, event.clientY, line); })}
        draggable={host.onDragStart !== undefined && !renaming}
        onDragStart={host.onDragStart && ((event) => host.onDragStart?.(event, mission, title))}
      >
        {renaming ? host.renaming?.field : (
          <>
            <div className="relative flex min-w-0 flex-1 items-center">
              {replaced && branch && <Branch />}
              <div className="min-w-0 flex-1">
                <MissionRowProvider value={value}>
                  <ProductPartsContext.Provider value={{
                    head: host.showAvatar && !run ? <ActiveAgentAvatar identity={identity} state={working ? 'thinking' : 'idle'} size="row" roleBadge={false} /> : undefined,
                    about: aboutMission(mission, { agent: identity.label, project, group, viewer: host.viewer }),
                    pinned: mission.pinned_at != null && where !== 'pinned',
                    fold,
                    nested: run,
                  }}>
                    {replaced ? <SlotSingle name={MISSION_ROW_SLOT} /> : <ProductMissionRow />}
                  </ProductPartsContext.Provider>
                </MissionRowProvider>
              </div>
              <RowActions mission={mission} line={line} />
            </div>
            <Slot name="mission.card.action" />
          </>
        )}
      </div>
      {/* A plugin paints the line alone: what unfolds stays in reach under it. */}
      {replaced && fold && <div className="flex min-w-0 px-2 pb-1 text-kit-small text-kit-muted-foreground">{fold}</div>}
      {works > 0 && open && <Works id={panel} mission={mission} head={host.showAvatar && !run} reach={reach} />}
      {runs && open && (
        <Tree id={panel} head={host.showAvatar} reach={reach}>{runs.map((one) => <MissionRow key={one.id} mission={one} run where={where} />)}</Tree>
      )}
    </div>
  );
}

const NO_WORKS = { total: 0, waiting: 0, working: 0, failed: 0 };

/** The product's line, the fallback of `mission.row`. */
export function ProductMissionRow(): ReactElement | null {
  const row = useMissionRow();
  const parts = useContext(ProductPartsContext);
  if (!row) return null;
  // At rest itself, a conversation whose works run is under way all the same.
  const state: { tone: LineTone; label: string } | null = row.state !== 'idle' ? { tone: row.state, label: row.stateLabel ?? '' }
    : row.works.working > 0 ? { tone: 'working', label: t('missionRail.working') } : null;
  const fold = parts?.fold ?? null;
  return (
    <MissionLine
      title={row.title.slice(0, 200)}
      head={parts?.head}
      about={parts?.about}
      nested={parts?.nested}
      selected={row.selected}
      onClick={row.open}
      end={<>
        {parts?.pinned && <MissionPinnedMark />}
        {row.time && <span title={formatDateTime(row.at)} suppressHydrationWarning>{row.time}</span>}
      </>}
      below={(state || fold) && <>{state && <Tone tone={state.tone}>{state.label}</Tone>}{state && fold && <span aria-hidden="true">·</span>}{fold}</>}
    />
  );
}

/** On the pointer or the focus; a finger has the menu alone, always there. */
function RowActions({ mission, line }: { mission: ListedMission; line: string }): ReactElement | null {
  const host = useHost();
  const stop = host.onStop && mission.running;
  const pinned = mission.pinned_at != null;
  if (!host.onMenu && !stop) return null;
  return (
    <span className={cn(
      'absolute end-1 top-1.5 z-[2] flex items-center rounded-kit-control bg-kit-surface-4 opacity-0 transition-opacity focus-within:opacity-100 group-hover/mission:opacity-100',
      // At rest it lies over the time, and must not take its clicks.
      'pointer-events-none focus-within:pointer-events-auto group-hover/mission:pointer-events-auto',
      'kit-coarse:pointer-events-auto kit-coarse:static kit-coarse:bg-transparent kit-coarse:opacity-100',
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
  );
}

/** How many, and how many failed: what runs or waits is the state of the line. */
function WorksLabel({ works: { total, failed } }: { works: ConversationSummary['works'] }): ReactElement {
  return <>{t('missionList.works', { count: total })}{failed > 0 && <>{' · '}<Tone tone="failed">{t('missionList.failedCount', { count: failed })}</Tone></>}</>;
}

function Works({ id, mission, ...tree }: { id: string; mission: ListedMission } & Pick<ComponentProps<typeof Tree>, 'head' | 'reach'>): ReactElement {
  const host = useHost();
  const { works, failed } = useWorks(mission.id, true, host.version);
  // No thread yet: it would lead to nothing.
  return works ? <Tree id={id} {...tree}><WorkList works={works} home={mission.project ?? host.project} /></Tree> : (
    <Tree id={id} head={tree.head} aria-busy={!failed}>
      <p className="px-2 py-1.5 text-kit-small text-kit-muted-foreground" role="status">{t(failed ? 'missionList.worksFailed' : 'missionList.worksLoading')}</p>
    </Tree>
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
        : finished.length > 0 && <MoreBranch onClick={() => setAll(true)}>{t('missionList.finished', { count: finished.length })}</MoreBranch>}
    </>
  );
}

/** The last branch of a tree that does not show all it holds. */
export function MoreBranch({ onClick, children }: { onClick: () => void; children: ReactNode }): ReactElement {
  return (
    <div className="flex items-center">
      <Branch />
      <Button variant="ghost" size="sm" className="px-2 text-kit-small font-medium" onClick={onClick}>{children}</Button>
    </div>
  );
}

const STEPS = ['code', 'review', 'merge', 'doc', 'research'] as const;

/** Null once finished: that is where a work is expected to end. */
function workState(work: WorkRow): { tone: LineTone; label: string } | null {
  if (work.state === 'done') return null;
  if (work.state === 'waiting') return { tone: 'waiting', label: waitLabel(work.waiting) };
  if (work.state === 'failed') return { tone: 'failed', label: t('missionList.failed') };
  const step = STEPS.find((type) => type === work.step?.type);
  if (!step) return { tone: 'working', label: t('missionRail.working') };
  const name = t(`missionList.step.${step}`);
  return { tone: 'working', label: work.step && work.step.iteration > 1 ? t('missionList.round', { step: name, round: work.step.iteration }) : name };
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
  const agent = mission?.agent_name ? host.identityOf(mission.agent_name) : null;
  const project = work.project && work.project !== home ? host.projectName(work.project) : null;
  const current = work.missions.some((run) => run.id === host.currentMissionId);
  const state = workState(work);
  const line = useId();
  // A work is named after its task, or after the mission that started it: the
  // new name of any other of its missions would show nowhere here.
  const named = work.kind === 'mission' && mission?.id === work.id ? line : null;
  if (host.renaming?.line === line) return <div data-mission-work={work.id} className="relative">{host.renaming.field}</div>;
  return (
    <div data-mission-work={work.id} data-mission-state={work.state} className="relative isolate"
      onContextMenu={host.onMenu && mission ? (event) => { event.preventDefault(); event.stopPropagation(); host.onMenu?.({ ...mission, project: work.project }, event.clientX, event.clientY, named); } : undefined}>
      <MissionLine
        nested={!attention}
        title={(work.title ?? (mission ? missionDisplayTitle(mission, t('missionRail.emptyTitle')) : t('missionRail.emptyTitle'))).slice(0, 200)}
        head={attention && host.showAvatar && agent ? <ActiveAgentAvatar identity={agent} state="idle" size="row" roleBadge={false} /> : undefined}
        about={[agent?.label, project, group].filter(Boolean).join(' · ')}
        selected={current}
        end={<span title={formatDateTime(work.last_activity_at)} suppressHydrationWarning>{timeLabel(work.last_activity_at, true)}</span>}
        below={state && <Tone tone={state.tone}>{state.label}</Tone>}
        disabled={!target}
        onClick={target ? () => host.onPick(target.id, target.action) : undefined}
      />
    </div>
  );
}

/** A group of missions: how far it is, and how many wait inside. */
export function GroupLine({ group, open, onToggle, controls }: { group: MissionGroupRow; open: boolean; onToggle: () => void; controls: string }): ReactElement {
  const { progress, waiting } = group;
  const steps = progress ? t('missionList.steps', { done: progress.done, total: progress.total }) : undefined;
  const percent = progress ? progress.percent ?? (progress.total ? (progress.done / progress.total) * 100 : 0) : 0;
  const toSee = t('missionList.toSee', { count: waiting.length });
  return (
    <div className="relative isolate">
      <MissionLine
        title={group.title}
        head={<ProgressRing label={group.title} value={percent} valueText={steps} className="size-7" />}
        about={steps}
        aria-expanded={open}
        aria-controls={open ? controls : undefined}
        data-mission-folder={group.id}
        onClick={onToggle}
        end={<>{waiting.length > 0 && <Count value={waiting.length} attention title={toSee} aria-label={toSee} />}<Chevron open={open} /></>}
      />
    </div>
  );
}
