'use client';

/**
 * Everything a person can do to a mission from a list: open it beside the
 * page, rename, fork, share, copy its ids, put it in a group, pin, archive,
 * delete, stop. One menu and its dialogs for every list that shows missions.
 */

import { useCallback, useState, type DragEvent, type ReactElement, type ReactNode } from 'react';
import { AppWindow, Archive, ArchiveRestore, Construction, Copy, GitFork, PanelLeft, PanelRight, Pencil, PictureInPicture2, Pin, PinOff, Share2, Square, TerminalSquare, Trash2, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { confirmAction } from '@/components/confirm-dialog/confirm-dialog-context';
import { useWidgetEditing } from '@/components/widget-host/widget-host';
import { useMe } from '@/hooks/use-me';
import { actingUser } from '@/lib/auth';
import { QUICK_OPEN_EDGES, canDragToIsland, chatSplitActions, startChatIslandDrag } from '@/lib/chat-island-drag';
import { chatIslandContent } from '@/lib/chat-island-params';
import { t } from '@/lib/i18n';
import { openInIsland, useIslandBus } from '@/lib/island-bus';
import { useLicense } from '@/lib/license';
import { archiveExplainerSkipped, setMissionArchived, skipArchiveExplainer } from '@/lib/mission-archive';
import { forkMission } from '@/lib/mission-fork';
import type { MissionGroups } from '@/lib/mission-list';
import { setMissionPinned } from '@/lib/mission-pin';
import { mayPurgeMission, purgeMission } from '@/lib/mission-purge';
import { shortSessionId } from '@/lib/mission-session-id';
import { sharingAvailable } from '@/lib/mission-sharing';
import { missionDisplayTitle } from '@/lib/mission-title';
import { FileContextMenu, type FileMenuItem } from './file-context-menu';
import { MissionRemovalDialog } from './mission-removal-dialog';
import { MissionShareSlot } from './mission-share';
import type { ListedMission } from './mission-row';
import type { MissionListReads } from './use-mission-list';

const ICON = 'size-3.5';

/** Picto of each button of the menu's "Open" row; `center` is the single choice below 768 px. */
const OPEN_ICONS: Partial<Record<string, LucideIcon>> = { float: PictureInPicture2, right: PanelRight, left: PanelLeft, center: AppWindow };

type Ask = { id: string; title: string };
/** `line`: the one that takes the field of the name, when it shows that name. */
type Menu = { mission: ListedMission; found: boolean; x: number; y: number; line: string | null };
type Renaming = { id: string; line: string; value: string };

const copy = (text: string): void => { void navigator.clipboard?.writeText(text).then(() => toast.success(text), () => {}); };

export function useMissionGestures({ agentId, currentMissionId, patch, groups, archives = false, archivable = true, onPick, onNew, onKill, onArchived, onDeleted, onChanged }: {
  agentId: string;
  currentMissionId: string | null;
  patch: MissionListReads['patch'];
  /** The groups a mission can be put in; a list that shows none gives none. */
  groups?: MissionGroups;
  /** The list on screen is the archive. */
  archives?: boolean;
  /** Whether the list belongs to a person who archives and pins. */
  archivable?: boolean;
  onPick: (id: string, actionId?: string | null) => void;
  onNew?: () => void;
  onKill?: (id: string) => Promise<void>;
  onArchived?: (id: string, archived: boolean | 'refused') => void;
  onDeleted?: (id: string) => void;
  /** Something changed that another list shows too. */
  onChanged?: () => void;
}) {
  const viewer = actingUser(useMe());
  const bus = useIslandBus();
  const editing = useWidgetEditing();
  const sharingOffered = sharingAvailable(useLicense());
  const [stopping, setStopping] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [renaming, setRenaming] = useState<Renaming | null>(null);
  const [archiveAsk, setArchiveAsk] = useState<Ask | null>(null);
  const [purgeAsk, setPurgeAsk] = useState<Ask | null>(null);
  const [shareAsk, setShareAsk] = useState<Ask | null>(null);
  const closeShare = useCallback(() => setShareAsk(null), []);
  const titleOf = (mission: ListedMission) => missionDisplayTitle(mission, t('missionRail.emptyTitle'));

  function stop(mission: ListedMission): void {
    void confirmAction({ title: t('missionRail.killConfirm'), confirmLabel: t('confirmDialog.stop'), destructive: true }).then(async (yes) => {
      if (!yes) return;
      setStopping(mission.id);
      try { await onKill?.(mission.id); } finally { setStopping(null); }
    });
  }

  async function archive(id: string, archived: boolean): Promise<void> {
    const change = patch(id, { archived });
    onArchived?.(id, archived);
    if (!await setMissionArchived(id, archived)) {
      change.undo();
      onArchived?.(id, 'refused');
      toast.error(t(archived ? 'missionRail.archiveFailed' : 'missionRail.restoreFailed'));
      return;
    }
    change.done();
    toast.success(t(archived ? 'missionRail.archived' : 'missionRail.restored'));
    onChanged?.();
  }

  /** Archives at once when the person asked not to be told again, else explains first. */
  async function askArchive(mission: ListedMission): Promise<void> {
    if (await archiveExplainerSkipped()) void archive(mission.id, true);
    else setArchiveAsk({ id: mission.id, title: titleOf(mission) });
  }

  /** At once; the line moves back on a refusal. */
  async function pin(mission: ListedMission, pinned: boolean): Promise<void> {
    const change = patch(mission.id, { pinned, pinned_at: pinned ? Date.now() : null });
    if (!await setMissionPinned(mission.id, pinned)) {
      change.undo();
      toast.error(t(pinned ? 'missionRail.pinFailed' : 'missionRail.unpinFailed'));
      return;
    }
    change.done();
    onChanged?.();
  }

  async function purge(id: string): Promise<void> {
    const change = patch(id, { gone: true });
    const outcome = await purgeMission(id);
    if (outcome !== 'deleted') {
      change.undo();
      toast.error(t(outcome === 'running' ? 'missionRail.deleteRunning' : 'missionRail.deleteFailed'));
      return;
    }
    change.done();
    onDeleted?.(id);
    toast.success(t('missionRail.deleted'));
    // The open chat would keep showing a conversation that no longer exists.
    if (id === currentMissionId) onNew?.();
    onChanged?.();
  }

  /** Forks on the source's agent, then opens the fork beside the list; with no
   *  workspace on screen, the chat takes it. The daemon summarises the source
   *  first, so the toast waits with the person. */
  async function fork(mission: ListedMission): Promise<void> {
    const id = toast.loading(t('missionRail.forking', { title: titleOf(mission) }));
    const forkId = await forkMission(mission.id);
    if (!forkId) {
      toast.error(t('missionRail.forkFailed'), { id });
      return;
    }
    toast.success(t('missionRail.forked'), { id });
    onChanged?.();
    const content = chatIslandContent(mission.agent_name ?? agentId, forkId);
    if (!(bus.present && openInIsland(content, { edge: bus.narrow ? 'center' : 'right' }))) onPick(forkId);
  }

  async function rename(id: string, value: string): Promise<void> {
    setRenaming(null);
    const title = value.replace(/\s+/g, ' ').trim() || null;
    const change = patch(id, { title });
    try {
      // A name typed here is `manual`: the daemon never overwrites it with a generated one.
      const response = await fetch(`/api/ui/missions/${encodeURIComponent(id)}/title`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title }),
      });
      if (!response.ok) throw new Error(String(response.status));
      change.done();
      onChanged?.();
    } catch {
      change.undo();
      toast.error(t('missionList.renameFailed'));
    }
  }

  async function place(missionId: string, group: string, remove: boolean): Promise<void> {
    const response = await fetch(`/api/ui/missions/${encodeURIComponent(missionId)}/group`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ group, ...(remove ? { remove } : {}) }),
    }).catch(() => null);
    if (!response?.ok) {
      toast.error(t(remove ? 'missionList.ungroupFailed' : 'missionList.groupFailed'));
      return;
    }
    patch(missionId, {}).done();
  }

  // Sections with no line between them (AGENTS.md rule 7): open, edit, copy,
  // end of life (last, where a slip of the pointer reaches them least).
  function itemsOf({ mission, found, line }: Menu): FileMenuItem[] {
    const item = (key: string, label: string, Icon: LucideIcon, onSelect: () => void, more: Partial<FileMenuItem> = {}): FileMenuItem =>
      ({ key, label, icon: <Icon className={ICON} />, onSelect, ...more });
    const edges = chatSplitActions(bus, mission.agent_name ?? agentId, mission.id, undefined, QUICK_OPEN_EDGES);
    const open: FileMenuItem[] = found || edges.length === 0
      ? [item('open', t('missionRail.open'), AppWindow, () => onPick(mission.id, null))]
      : [{
          key: 'open', label: t('missionRail.open'), icon: <span aria-hidden className={`${ICON} shrink-0`} />, onSelect: () => {},
          actions: edges.map((edge) => {
            const Icon = OPEN_ICONS[edge.edge] ?? AppWindow;
            return { key: edge.key, label: edge.label, icon: <Icon className={ICON} />, onSelect: edge.onSelect };
          }),
        }];
    const copyId = item('copy-id', t('chatPage.copyMissionId'), Copy, () => copy(mission.id));
    const inArchive = archives || mission.archived === true;
    // The list is made of conversations: pinning or archiving one of their works would show nowhere.
    const listed = archivable && (found || archives || mission.conversation !== undefined);
    const archiveItems = !listed ? [] : [inArchive
      ? item('restore', t('missionRail.restore'), ArchiveRestore, () => { void archive(mission.id, false); })
      : item('archive', t('missionRail.archive'), Archive, () => { void askArchive(mission); })];
    // A search result carries only what it found: the rest of its menu would be a guess.
    if (found) return [...open, copyId, ...archiveItems];

    const session = mission.session_id ?? null;
    return [
      ...open,
      ...(line ? [item('rename', t('chatPage.renameMission'), Pencil, () => setRenaming({ id: mission.id, line, value: titleOf(mission) }))] : []),
      item('fork', t('missionRail.fork'), GitFork, () => { void fork(mission); }),
      // Pro: only the owner shares, and only where several accounts exist. The routes check both again.
      ...(sharingOffered && viewer && mission.owner?.id === viewer.id
        ? [item('share', t('missionSharing.menu'), Share2, () => setShareAsk({ id: mission.id, title: titleOf(mission) }))] : []),
      ...groupItems(mission),
      copyId,
      ...(session ? [item('copy-session-id', t('chatPage.copyCliSessionId'), TerminalSquare, () => copy(session), { detail: shortSessionId(session), title: session })] : []),
      ...(listed && !inArchive
        ? [mission.pinned_at != null
            ? item('unpin', t('missionRail.unpin'), PinOff, () => { void pin(mission, false); })
            : item('pin', t('missionRail.pin'), Pin, () => { void pin(mission, true); })] : []),
      ...archiveItems,
      ...(mayPurgeMission(mission, viewer) ? [item('delete', t('missionRail.delete'), Trash2, () => setPurgeAsk({ id: mission.id, title: titleOf(mission) }), { danger: true })] : []),
      ...(onKill && mission.running ? [item('stop', t('chatPage.stopMission'), Square, () => stop(mission), { danger: true })] : []),
    ];
  }

  /** Every open group that takes missions; the ones it was put in by hand come out of them. */
  function groupItems(mission: ListedMission): FileMenuItem[] {
    const open = groups?.groups.filter((group) => group.assignable && group.closed_at == null) ?? [];
    if (!groups || open.length === 0) return [];
    const links = groups.memberships[mission.id] ?? [];
    return [{
      key: 'group', label: t('missionList.addToGroup'), icon: <Construction className={ICON} />, onSelect: () => {},
      submenu: open.map((group) => {
        const via = links.find((link) => link.group === group.id && link.via !== 'started')?.via;
        // In it through its task or its parent: only that link, kept elsewhere, can take it out.
        const byHand = via === 'mission';
        return {
          key: group.id,
          label: group.title,
          icon: <Construction className={`${ICON} shrink-0`} />,
          checked: via !== undefined,
          title: byHand ? t('missionList.removeFromGroup') : via ? t('missionList.inGroupByWork') : undefined,
          onSelect: () => {
            if (via && !byHand) toast.info(t('missionList.inGroupByWork'));
            else void place(mission.id, group.id, byHand);
          },
        };
      }),
    }];
  }

  const layer: ReactElement = (
    <>
      {menu && <FileContextMenu x={menu.x} y={menu.y} label={titleOf(menu.mission)} items={itemsOf(menu)} onClose={() => setMenu(null)} />}
      {shareAsk && <MissionShareSlot missionId={shareAsk.id} title={shareAsk.title} onClose={closeShare} />}
      {archiveAsk && (
        <MissionRemovalDialog
          open
          title={t('missionRemoval.archiveTitle')}
          missionTitle={archiveAsk.title}
          description={t('missionRemoval.archiveBody')}
          kept={[t('missionRemoval.keptDatabase'), t('missionRemoval.keptMemory'), t('missionRemoval.keptSearch'), t('missionRemoval.keptRun')]}
          dontShowAgain
          actions={[{
            key: 'archive',
            label: t('missionRemoval.archiveAction'),
            onSelect: (skip) => {
              setArchiveAsk(null);
              if (skip) skipArchiveExplainer();
              void archive(archiveAsk.id, true);
            },
          }]}
          onCancel={() => setArchiveAsk(null)}
        />
      )}
      {purgeAsk && (
        <MissionRemovalDialog
          open
          danger
          title={t('missionRemoval.deleteTitle')}
          missionTitle={purgeAsk.title}
          description={t('missionRemoval.deleteBody')}
          lost={[t('missionRemoval.lostConversation'), t('missionRemoval.lostSearch'), t('missionRemoval.lostFiles'), t('missionRemoval.lostCliHistory')]}
          kept={[t('missionRemoval.keptTasks'), t('missionRemoval.keptChildren'), t('missionRemoval.keptLearnings')]}
          actions={[
            // Archiving keeps everything: offered beside the gesture that keeps nothing.
            ...(archivable && !archives
              ? [{ key: 'archive', label: t('missionRemoval.archiveAction'), variant: 'outline' as const, onSelect: () => { setPurgeAsk(null); void archive(purgeAsk.id, true); } }]
              : []),
            { key: 'delete', label: t('missionRemoval.deleteAction'), variant: 'destructive' as const, onSelect: () => { setPurgeAsk(null); void purge(purgeAsk.id); } },
          ]}
          onCancel={() => setPurgeAsk(null)}
        />
      )}
    </>
  );

  const field: ReactNode = renaming && (
    <input
      autoFocus
      value={renaming.value}
      maxLength={200}
      placeholder={t('chatPage.missionNamePlaceholder')}
      aria-label={t('chatPage.renameMission')}
      onChange={(event) => setRenaming({ ...renaming, value: event.target.value })}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={() => void rename(renaming.id, renaming.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') void rename(renaming.id, renaming.value);
        if (event.key === 'Escape') setRenaming(null);
      }}
      className="h-10 w-full rounded-kit-item bg-kit-surface-4 px-3 text-kit-ui font-semibold text-kit-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring kit-coarse:text-base"
    />
  );

  return {
    viewer,
    layer,
    /** The menu of a mission the search found. */
    openFound: (mission: ListedMission, x: number, y: number) => setMenu({ mission, found: true, x, y, line: null }),
    /** What the lines of the list take from here. */
    host: {
      viewer,
      stopping,
      renaming: renaming && { line: renaming.line, field },
      onMenu: (mission: ListedMission, x: number, y: number, line: string | null) => setMenu({ mission, found: false, x, y, line }),
      ...(archivable && !archives ? { onPin: (mission: ListedMission, pinned: boolean) => { void pin(mission, pinned); } } : {}),
      ...(onKill ? { onStop: stop } : {}),
      // A mission opens next to the page on screen; not while the layout is
      // edited, where the card itself is what moves.
      ...(canDragToIsland(bus) && !editing
        ? { onDragStart: (event: DragEvent, mission: ListedMission, label: string) => startChatIslandDrag(event, mission.agent_name ?? agentId, mission.id, { label }) } : {}),
    },
  };
}
