'use client';

/** The titled parts of a missions list, and the whole list in its order. */

import { useId, useState, type ReactElement, type ReactNode } from 'react';
import { Button } from '@/components/kit/actions';
import { Count } from '@/components/kit/display';
import { Disclosure } from '@/components/kit/settings';
import { t } from '@/lib/i18n';
import { formatDate } from '@/lib/intl';
import { dayOf, groupNameOf, type GroupContent, type MissionGroupRow, type MissionGroups, type MissionListView } from '@/lib/mission-list';
import { GroupLine, MissionRow, WorkLine, WorkList } from './mission-row';

export function Section({ title, count, attention, name, children }: {
  title: string;
  count?: number;
  attention?: boolean;
  name: string;
  children: ReactNode;
}): ReactElement {
  const id = useId();
  return (
    <section aria-labelledby={id} data-missions-section={name} className="pb-3">
      <h3 id={id} className="flex items-center gap-2 px-2 py-1.5 text-kit-small font-semibold text-kit-muted-foreground">
        {title}
        {count !== undefined && <Count value={count} attention={attention} />}
      </h3>
      {children}
    </section>
  );
}

/** "Today", "Yesterday", then the day in full: the year only when it is another one. */
export function dayLabel(day: string, now: number = Date.now()): string {
  if (day === dayOf(now)) return t('missionList.today');
  const date = new Date(now);
  if (day === dayOf(new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1).getTime())) return t('missionList.yesterday');
  const label = formatDate(new Date(`${day}T00:00`), {
    weekday: 'long', day: 'numeric', month: 'long', ...(day.slice(0, 4) === String(date.getFullYear()) ? {} : { year: 'numeric' as const }),
  });
  return label.charAt(0).toLocaleUpperCase() + label.slice(1);
}

export function DaySection({ day, children }: { day: string; children: ReactNode }): ReactElement {
  return <Section name={day} title={dayLabel(day)}>{children}</Section>;
}

export function MissionSections({ view, groups, contents, isOpen, onToggle, onSeeAll, hasMore, loadingMore, moreFailed, onMore }: {
  view: MissionListView;
  groups: MissionGroups;
  contents: Readonly<Record<string, GroupContent>>;
  isOpen: (group: string) => boolean;
  onToggle: (group: string) => void;
  /** Everything of a group too large to unfold here: the search takes over. */
  onSeeAll: (group: MissionGroupRow) => void;
  hasMore: boolean;
  loadingMore: boolean;
  moreFailed: boolean;
  onMore: () => void;
}): ReactElement {
  const [routinesOpen, setRoutinesOpen] = useState(false);
  return (
    <>
      {view.waiting.length > 0 && (
        <Section name="waiting" title={t('missionList.forYou')} count={view.waiting.length} attention>
          {view.waiting.map((item) => (item.kind === 'conversation'
            ? <MissionRow key={item.row.id} mission={item.row} group={groupNameOf(item.row.id, groups)} dated attention where="waiting" />
            : <WorkLine key={item.work.id} work={item.work} home={null} attention group={item.group.title} />))}
        </Section>
      )}
      {view.pinned.length > 0 && (
        <Section name="pinned" title={t('missionList.pinned')}>
          {view.pinned.map((row) => <MissionRow key={row.id} mission={row} group={groupNameOf(row.id, groups)} dated where="pinned" />)}
        </Section>
      )}
      {view.groups.length > 0 && (
        <Section name="groups" title={t('missionList.groups')} count={view.groups.length}>
          {view.groups.map((group) => (
            <Folder key={group.id} group={group} open={isOpen(group.id)} content={contents[group.id]} onToggle={() => onToggle(group.id)} onSeeAll={() => onSeeAll(group)} />
          ))}
        </Section>
      )}
      {groups.failing.length > 0 && <p role="status" className="px-2 pb-3 text-kit-small text-warning">{t('missionList.groupsFailing')}</p>}
      {view.days.map(({ day, rows }) => (
        <DaySection key={day} day={day}>
          {rows.map((row) => <MissionRow key={row.id} mission={row} group={groupNameOf(row.id, groups)} where="day" />)}
        </DaySection>
      ))}
      {(hasMore || moreFailed) && (
        <div className="grid place-items-center gap-1 pb-3">
          {moreFailed && <p role="status" className="text-kit-small text-warning">{t('missionList.moreFailed')}</p>}
          <Button variant="ghost" size="sm" loading={loadingMore} onClick={onMore} data-missions-more="">{t('missionList.loadMore')}</Button>
        </div>
      )}
      {view.routines.length > 0 && (
        <Disclosure title={t('missionList.routines')} summary={<Count value={view.routines.length} />} open={routinesOpen} onOpenChange={setRoutinesOpen} className="gap-1 px-2 pb-3" data-missions-section="routines">
          <div className="-mx-2">
            {view.routines.map(({ latest, earlier }) => <MissionRow key={latest.id} mission={latest} earlier={earlier} dated where="routine" />)}
          </div>
        </Disclosure>
      )}
    </>
  );
}

function Folder({ group, open, content, onToggle, onSeeAll }: { group: MissionGroupRow; open: boolean; content?: GroupContent; onToggle: () => void; onSeeAll: () => void }): ReactElement {
  const id = useId();
  // An archived conversation is only here because it waits: the top of the list shows it, and nothing else does.
  const conversations = content?.conversations.filter((row) => !row.archived) ?? [];
  const empty = content && conversations.length === 0 && content.works.length === 0;
  return (
    <div>
      <GroupLine group={group} open={open} onToggle={onToggle} controls={id} />
      {open && (
        <div id={id} role="group" aria-label={group.title} aria-busy={!content} data-mission-folder-content={group.id} className="pb-2 ps-3">
          {!content ? <p role="status" className="px-2 py-2 text-kit-small text-kit-muted-foreground">{t('missionRail.listLoading')}</p> : (
            <>
              {conversations.map((row) => <MissionRow key={row.id} mission={row} dated where="group" />)}
              {content.works.length > 0 && <WorkList works={content.works} home={group.project} />}
              {empty && !content.truncated && <p className="px-2 py-2 text-kit-small text-kit-muted-foreground">{t('missionList.groupEmpty')}</p>}
              {content.truncated && <Button variant="ghost" size="sm" onClick={onSeeAll}>{t('missionList.seeAll')}</Button>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
