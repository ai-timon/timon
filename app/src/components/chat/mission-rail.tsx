'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { CalendarDays, Check, Filter, SquarePen } from 'lucide-react';
import * as Dropdown from '@radix-ui/react-dropdown-menu';

import { useAgentIdentities } from '@/components/agent-avatar';
import { Button, IconButton } from '@/components/kit/actions';
import { Skeleton } from '@/components/kit/display';
import { Popover } from '@/components/kit/overlays';
import { useWidgetAttention } from '@/components/widget-host/widget-self';
import { useProjectMeta } from '@/hooks/use-project-meta';
import { useStoredLayout } from '@/hooks/use-stored-layout';
import { t } from '@/lib/i18n';
import { archivedMissionsQuery } from '@/lib/mission-archive';
import { buildMissionList, groupsOf } from '@/lib/mission-list';
import { MISSION_RAIL_DISPLAY_SCOPE, missionRailDisplayChanged, readMissionRailDisplay, writeMissionRailDisplay, type MissionRailDisplay } from '@/lib/mission-rail-display';
import { NO_SEARCH, isSearching, missionSearchUrl, shownResults, type MissionSearch, type MissionSearchResult } from '@/lib/mission-rail-search';
import { NativeViewCover } from '@/lib/native-view-cover';
import type { MissionSummary } from './chat-types';
import { MissionRow, MissionRowHostProvider, type ListedMission, type MissionRowHost } from './mission-row';
import { MissionSearchField, MissionSearchResults, PeriodPicker, useMissionSearch } from './mission-search';
import { MissionSections } from './mission-sections';
import { NewMissionMenu, type NewMissionOptions } from './new-mission-menu';
import { useMissionGestures } from './use-mission-gestures';
import { useMissionList, type MissionListScope } from './use-mission-list';

const CHECK_ITEM = 'flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 outline-none focus:bg-muted data-[disabled]:opacity-50';
const MENU_LABEL = 'px-2 py-1 text-[10.5px] font-medium text-muted-foreground';

/**
 * The missions, as a panel the client half of `@timon/missions` places in a
 * widget zone (§10.12), and as the list of the Missions page.
 *
 * What waits for the person comes first, whatever holds it; then the pins, the
 * groups of missions a plugin keeps (Chantiers), the other conversations by
 * day, and the routines. Without such a plugin the list is the same, less that
 * section.
 *
 * Memoised: the page around it renders for every fragment of a voice call and
 * every step of a turn, and its rows only follow its own props.
 */
export const MissionRail = memo(function MissionRail({
  agentId,
  project,
  everything = false,
  currentMissionId,
  openConversationId = null,
  thinking,
  onPick,
  onNew,
  newMission,
  onKill,
  onMissionsChanged,
}: {
  agentId: string;
  /** The project whose missions are listed; null = the agent's alone. */
  project: string | null;
  /** Every mission the person may see, whatever its project: the Missions page. */
  everything?: boolean;
  currentMissionId: string | null;
  /** The conversation the open mission descends from, itself included. */
  openConversationId?: string | null;
  thinking?: boolean;
  onPick: (id: string, permId?: string | null) => void;
  onNew?: () => void;
  newMission?: NewMissionOptions | null;
  onKill?: (id: string) => Promise<void>;
  /** Asks the chat to read its own list again, after an archive or a restore. */
  onMissionsChanged?: () => void;
}): ReactElement {
  const { identityOf } = useAgentIdentities();
  const projects = useProjectMeta();
  const projectName = useCallback((slug: string) => projects.get(slug)?.name || slug, [projects]);
  const store = useStoredLayout(MISSION_RAIL_DISPLAY_SCOPE);
  const display = readMissionRailDisplay(store.raw);
  // A patch on the row as it stands when written: replayed after another
  // window's write (TODO #647), it keeps that window's other settings.
  const setDisplay = (change: (row: MissionRailDisplay) => Partial<MissionRailDisplay>) => {
    void store.update((raw) => {
      const row = readMissionRailDisplay(raw);
      return writeMissionRailDisplay({ ...row, ...change(row) });
    });
  };
  /** Per window, never stored: a filter nobody remembers setting would empty the list. */
  const [onlyAgent, setOnlyAgent] = useState<string | null>(null);
  /** The current missions or the person's archive (TODO #1228); per window, like the agent. */
  const [archives, setArchives] = useState(false);
  const [search, setSearch] = useState<MissionSearch>(NO_SEARCH);
  const searching = isSearching(search);
  const found = useMissionSearch(search);
  /** The group of the open mission unfolds by itself; folded by hand, it stays so in this window. */
  const [foldedHere, setFoldedHere] = useState<ReadonlySet<string>>(() => new Set());
  /** The groups of the open conversation, known once the list is read: one more read then unfolds them. */
  const [holding, setHolding] = useState<readonly string[]>([]);

  const scope = useMemo<MissionListScope>(() => (everything ? { project: null, agent: null } : { project, agent: agentId }), [everything, project, agentId]);
  const isOpen = (group: string) => display.openGroups.includes(group) || (holding.includes(group) && !foldedHere.has(group));
  const openGroups = [...new Set([...display.openGroups, ...holding])].filter(isOpen);
  const reads = useMissionList(scope, { onlyAgent, byHand: display.mineOnly, openGroups, paused: archives });
  const { rows, groups, contents, routines } = reads;
  const view = useMemo(() => buildMissionList({ rows, groups, contents, scope, routines }), [rows, groups, contents, scope, routines]);

  const openGroupIds = openConversationId ? groupsOf(openConversationId, groups).map((group) => group.id).join('\n') : '';
  useEffect(() => { setHolding(openGroupIds ? openGroupIds.split('\n') : []); }, [openGroupIds]);

  const toggleGroup = (group: string) => {
    const open = isOpen(group);
    setFoldedHere((before) => {
      const next = new Set(before);
      if (open) next.add(group);
      else next.delete(group);
      return next;
    });
    setDisplay(({ openGroups: stored }) => {
      const others = stored.filter((id) => id !== group);
      return { openGroups: open ? others : [...others, group] };
    });
  };

  // The archive holds missions of any depth, as they were put there one by one.
  const [archived, setArchived] = useState<MissionSummary[] | null>(null);
  const loadArchived = useCallback(async () => {
    try {
      const response = await fetch(archivedMissionsQuery(scope), { cache: 'no-store' });
      const body = response.ok ? await response.json() as { missions?: MissionSummary[] } : {};
      setArchived(body.missions ?? []);
    } catch {
      setArchived([]);
    }
  }, [scope]);
  useEffect(() => {
    if (!archives) return;
    setArchived(null);
    void loadArchived();
  }, [archives, loadArchived]);
  const leaveArchive = (id: string) => setArchived((before) => before?.filter((mission) => mission.id !== id) ?? before);

  /** Archives and restores made here, as the results of the search on screen see them: a new search reads them itself. */
  const searchKey = missionSearchUrl(search);
  const [local, setLocal] = useState<{ of: string; archived: Readonly<Record<string, boolean>> }>({ of: searchKey, archived: {} });
  const archivedNow = local.of === searchKey ? local.archived : {};

  const gestures = useMissionGestures({
    agentId, currentMissionId, patch: reads.patch, groups, archives, onPick, onNew, onKill,
    onChanged: onMissionsChanged,
    onArchived: (id, state) => {
      const { [id]: _dropped, ...rest } = archivedNow;
      setLocal({ of: searchKey, archived: state === 'refused' ? rest : { ...rest, [id]: state } });
      if (state === false) leaveArchive(id);
      if (state === 'refused' && archives) void loadArchived();
    },
    onDeleted: leaveArchive,
  });

  useWidgetAttention(view.waiting.length > 0 ? t('missionList.toSee', { count: view.waiting.length }) : null);

  // The agents seen in the whole list: narrowed to one, it no longer names the others.
  const [agents, setAgents] = useState<readonly string[]>([]);
  useEffect(() => {
    if (onlyAgent !== null) return;
    const names = [...new Set(rows.flatMap((row) => row.agent_name ?? []))].sort();
    setAgents((before) => (before.join('\n') === names.join('\n') ? before : names));
  }, [rows, onlyAgent]);

  const host: MissionRowHost = {
    ...gestures.host,
    identityOf, agentId, currentMissionId, openConversationId, thinking, project: scope.project, projectName,
    showAvatar: display.showAvatar, version: reads.version, onPick,
  };
  const filtered = archives || onlyAgent !== null || search.period !== null || missionRailDisplayChanged(display);

  const filter = (
    <FilterMenu key="filter" filtered={filtered} search={search} onSearch={setSearch}>
      <Dropdown.Group>
        <Dropdown.Label className={MENU_LABEL}>{t('missionRail.view')}</Dropdown.Label>
        <Dropdown.RadioGroup value={archives ? 'archives' : 'current'} onValueChange={(value) => setArchives(value === 'archives')}>
          <Choice value="current" label={t('missionRail.viewCurrent')} mark={{ 'data-mission-view': 'current' }} />
          <Choice value="archives" label={t('missionRail.viewArchives')} mark={{ 'data-mission-view': 'archives' }} />
        </Dropdown.RadioGroup>
      </Dropdown.Group>
      {!archives && agents.length > 1 && (
        <Dropdown.Group>
          <Dropdown.Label className={MENU_LABEL}>{t('missionList.agent')}</Dropdown.Label>
          <Dropdown.RadioGroup value={onlyAgent ?? ''} onValueChange={(value) => setOnlyAgent(value || null)}>
            <Choice value="" label={t('missionList.allAgents')} />
            {agents.map((name) => <Choice key={name} value={name} label={identityOf(name).label} />)}
          </Dropdown.RadioGroup>
        </Dropdown.Group>
      )}
      <Dropdown.Group>
        <Dropdown.Label className={MENU_LABEL}>{t('missionRail.display')}</Dropdown.Label>
        <Toggle label={t('missionRail.automated')} checked={!display.mineOnly} disabled={!store.ready} onChange={(on) => setDisplay(() => ({ mineOnly: !on }))} />
        <Toggle label={t('missionRail.avatar')} checked={display.showAvatar} disabled={!store.ready} onChange={(on) => setDisplay(() => ({ showAvatar: on }))} />
      </Dropdown.Group>
    </FilterMenu>
  );
  const create = onNew && (
    <NewMissionMenu key="new" current={agentId} options={newMission} onNew={onNew}>
      <IconButton size="sm" aria-label={t('missionRail.newMission')} icon={<SquarePen />} />
    </NewMissionMenu>
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-mission-list="">
      <div className="flex shrink-0 items-center px-2 pb-2 pt-1">
        <MissionSearchField search={search} onChange={setSearch} actions={create ? [filter, create] : [filter]} onSubmit={() => {
          const first = found.phase === 'done' ? shownResults(found.answer)[0] : undefined;
          if (first) onPick(first.mission_id);
        }} />
      </div>
      {gestures.layer}
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-1.5 pb-1.5">
        <MissionRowHostProvider value={host}>
          {searching ? (
            <MissionSearchResults search={search} state={found} host={host} onChange={setSearch} archivedNow={archivedNow}
              onMenu={(result, x, y) => gestures.openFound(foundMission(result, archivedNow), x, y)} />
          ) : archives ? (
            archived?.length ? archived.map((mission) => <MissionRow key={mission.id} mission={mission} dated flat where="archive" />)
              : <Empty text={t(archived === null ? 'missionRail.archivesLoading' : 'missionRail.noArchives')} />
          ) : reads.failed ? (
            <div role="status" className="flex flex-col items-start gap-2 px-2 py-3 text-kit-small text-kit-muted-foreground">
              {t('missionList.failedToLoad')}
              <Button size="sm" onClick={reads.reload}>{t('missionList.retry')}</Button>
            </div>
          ) : reads.loading ? (
            <div role="status" aria-label={t('missionRail.listLoading')} className="flex flex-col gap-2 px-2 py-1">
              {[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-9 w-full" />)}
            </div>
          ) : rows.length === 0 && view.groups.length === 0 ? (
            <Empty text={t(display.mineOnly ? 'missionOrigin.noneByHand' : 'missionRail.noMissions')} />
          ) : (
            <MissionSections view={view} groups={groups} contents={contents} isOpen={isOpen} onToggle={toggleGroup}
              onSeeAll={(group) => setSearch({ ...NO_SEARCH, group: { id: group.id, title: group.title } })}
              hasMore={reads.hasMore} loadingMore={reads.loadingMore} moreFailed={reads.moreFailed} onMore={reads.loadMore} />
          )}
        </MissionRowHostProvider>
      </div>
    </div>
  );
});

/** The filters, and the calendar one of them opens in place of the menu. */
function FilterMenu({ filtered, search, onSearch, children }: {
  filtered: boolean;
  search: MissionSearch;
  onSearch: (next: MissionSearch) => void;
  children: ReactNode;
}): ReactElement {
  const [menu, setMenu] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const toCalendar = useRef(false);
  return (
    <Dropdown.Root open={menu} onOpenChange={setMenu}>
      {/* The button opens the menu: the calendar only hangs from it. */}
      <Popover context open={calendar} onOpenChange={setCalendar} title={t('missionSearch.byDate')}
        triggerEvents={{ 'aria-haspopup': 'menu', 'aria-expanded': menu, 'aria-controls': undefined }}
        trigger={(
          <Dropdown.Trigger asChild>
            <IconButton size="sm" aria-label={t('missionRail.filter')} icon={(
              <span className="relative flex">
                <Filter />
                {filtered && <span data-filter-dot className="absolute -end-1 -top-1 size-1.5 rounded-full bg-kit-primary" />}
              </span>
            )} />
          </Dropdown.Trigger>
        )}>
        <PeriodPicker value={search.period} onChange={(period) => onSearch({ ...search, period })} />
      </Popover>
      <Dropdown.Portal>
        <Dropdown.Content sideOffset={6} align="end" onCloseAutoFocus={(event) => {
          // Opened once the menu has let go of the focus, which it would take back from the calendar.
          if (!toCalendar.current) return;
          toCalendar.current = false;
          event.preventDefault();
          setCalendar(true);
        }} className="z-50 flex max-h-[min(28rem,80vh)] min-w-48 flex-col gap-2 overflow-y-auto rounded-lg border border-border bg-popover p-1 text-xs text-popover-foreground shadow-elev-2">
          <NativeViewCover />
          <Dropdown.Item data-mission-by-date="" onSelect={() => { toCalendar.current = true; }} className={CHECK_ITEM}>
            <CalendarDays aria-hidden="true" className="size-3" />
            {t('missionSearch.byDate')}
          </Dropdown.Item>
          {children}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

/** What the menu of a search result needs of the mission it found. */
function foundMission(result: MissionSearchResult, archivedNow: Readonly<Record<string, boolean>>): ListedMission {
  return {
    id: result.mission_id, mission: result.mission, status: result.status, running: false, started_at: result.started_at, ended_at: null,
    title: result.title, task_title: result.task_title, agent_name: result.agent_name, archived: archivedNow[result.mission_id] ?? result.archived,
  };
}

function Empty({ text }: { text: string }): ReactElement {
  return <p className="px-2 py-3 text-kit-small text-kit-muted-foreground">{text}</p>;
}

function Tick(): ReactElement {
  return <span className="grid w-3 place-items-center"><Dropdown.ItemIndicator><Check className="size-3" /></Dropdown.ItemIndicator></span>;
}

function Choice({ value, label, mark }: { value: string; label: string; mark?: Record<string, string> }): ReactElement {
  return (
    <Dropdown.RadioItem value={value} {...mark} onSelect={(event) => event.preventDefault()} className={CHECK_ITEM}>
      <Tick />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </Dropdown.RadioItem>
  );
}

function Toggle({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled: boolean; onChange: (on: boolean) => void }): ReactElement {
  return (
    <Dropdown.CheckboxItem checked={checked} disabled={disabled} onSelect={(event) => event.preventDefault()} onCheckedChange={(on) => onChange(on === true)} className={CHECK_ITEM}>
      <Tick />
      {label}
    </Dropdown.CheckboxItem>
  );
}
