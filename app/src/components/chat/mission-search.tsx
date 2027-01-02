'use client';

/**
 * The search of the missions list: its field, which also holds the list's own
 * buttons, the calendar that searches by date, and the results by day, archived
 * missions included.
 */

import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { Search, X } from 'lucide-react';
import { Button, IconButton, Input } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { Tag } from '@/components/kit/display';
import { Calendar, type CalendarPeriod } from '@/components/kit/tracking';
import { ActiveAgentAvatar } from '@/components/agent-avatar';
import { t } from '@/lib/i18n';
import { formatDateTime, formatTime, systemTimeZone } from '@/lib/intl';
import { periodLabel } from '@/lib/mission-dates';
import { byDay, dayOf } from '@/lib/mission-list';
import {
  MISSION_SEARCH_DEBOUNCE_MS, fetchMissionSearch, isSearching, periodShortcuts, resultMoment, shownResults,
  type MissionSearch, type MissionSearchAnswer, type MissionSearchResult,
} from '@/lib/mission-rail-search';
import { missionDisplayTitle } from '@/lib/mission-title';
import { MissionLine } from './mission-line';
import type { MissionRowHost } from './mission-row';
import { DaySection } from './mission-sections';

export type MissionSearchState = {
  phase: 'idle' | 'loading' | 'done' | 'failed';
  /** The rows of the previous question stay until the new answer: the list does not collapse at every key. */
  answer: MissionSearchAnswer | null;
  loadingMore: boolean;
};

const IDLE: MissionSearchState = { phase: 'idle', answer: null, loadingMore: false };

/** Debounced, and the request in flight aborted by the next one: a slow answer never paints over a newer one. */
export function useMissionSearch(search: MissionSearch): MissionSearchState & { more: () => void } {
  const [state, setState] = useState(IDLE);
  const key = JSON.stringify([search.q.trim(), search.period, search.group?.id ?? null]);
  const current = useRef(search);
  current.current = search;
  const flight = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!isSearching(current.current)) {
      setState(IDLE);
      return;
    }
    setState((shown) => ({ phase: 'loading', answer: shown.answer, loadingMore: false }));
    const abort = new AbortController();
    flight.current = abort;
    const timer = window.setTimeout(() => {
      fetchMissionSearch(current.current, null, abort.signal).then(
        (answer) => { if (!abort.signal.aborted) setState({ phase: 'done', answer, loadingMore: false }); },
        () => { if (!abort.signal.aborted) setState({ phase: 'failed', answer: null, loadingMore: false }); },
      );
    }, MISSION_SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [key]);

  const { answer, loadingMore } = state;
  const more = useCallback(() => {
    const abort = flight.current;
    if (!answer?.next || loadingMore || !abort) return;
    setState((shown) => ({ ...shown, loadingMore: true }));
    fetchMissionSearch(current.current, answer.next, abort.signal).then(
      (page) => { if (!abort.signal.aborted) setState({ phase: 'done', answer: { ...page, results: [...answer.results, ...page.results] }, loadingMore: false }); },
      () => { if (!abort.signal.aborted) setState((shown) => ({ ...shown, loadingMore: false })); },
    );
  }, [answer, loadingMore]);
  return { ...state, more };
}

/** Room for the buttons at the end of the field, a finger's being wider. */
const END_ROOM = ['pe-4', 'pe-10 kit-coarse:pe-14', 'pe-[4.5rem] kit-coarse:pe-24', 'pe-[6.5rem] kit-coarse:pe-36'];

export function MissionSearchField({ search, onChange, onSubmit, actions }: {
  search: MissionSearch;
  onChange: (next: MissionSearch) => void;
  onSubmit: () => void;
  /** Icon buttons held by the field: the filter, a new mission. */
  actions: readonly ReactElement[];
}): ReactElement {
  const field = useRef<HTMLDivElement>(null);
  return (
    <div ref={field} data-mission-search-field="" className="min-w-0 flex-1">
      <Input
        type="search"
        icon={<Search />}
        value={search.q}
        maxLength={500}
        placeholder={t('missionSearch.placeholder')}
        aria-label={t('missionSearch.label')}
        title={t('missionSearch.label')}
        onChange={(event) => onChange({ ...search, q: event.target.value })}
        onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); onSubmit(); } }}
        className={cn('[&::-webkit-search-cancel-button]:hidden', END_ROOM[actions.length + (search.q ? 1 : 0)])}
        end={(
          <span className="flex items-center">
            {search.q && (
              <IconButton size="sm" aria-label={t('missionSearch.clear')} icon={<X />} onClick={() => {
                onChange({ ...search, q: '' });
                field.current?.querySelector('input')?.focus();
              }} />
            )}
            {actions}
          </span>
        )}
      />
    </div>
  );
}

/** A day in one click, a period in two; a dot under the days that had missions. */
export function PeriodPicker({ value, onChange }: {
  value: CalendarPeriod | null;
  /** `inOneGo`: a shortcut, where a day of the calendar may be the first half of a period. */
  onChange: (period: CalendarPeriod, inOneGo: boolean) => void;
}): ReactElement {
  const [days, setDays] = useState<readonly string[]>([]);
  const month = useRef('');
  const load = useCallback((shown: string) => {
    month.current = shown;
    setDays([]);
    fetch(`/api/ui/missions/days?${new URLSearchParams({ month: shown, tz: systemTimeZone() })}`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : { days: [] }))
      .then((body: { days?: string[] }) => { if (month.current === shown) setDays(body.days ?? []); })
      // The dots are a help: without them every day can still be picked.
      .catch(() => {});
  }, []);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5">
        {periodShortcuts().map(({ key, period }) => {
          const chosen = value?.from === period.from && value.to === period.to;
          return (
            <Button key={key} size="sm" variant={chosen ? 'primary' : 'secondary'} aria-pressed={chosen} onClick={() => onChange(period, true)}>
              {t(`missionSearch.period.${key}`)}
            </Button>
          );
        })}
      </div>
      <Calendar aria-label={t('missionSearch.byDate')} value={value} onValueChange={(period) => onChange(period, false)} activeDays={days} activeLabel={t('missionSearch.activeDay')}
        max={dayOf(Date.now())} onMonthChange={load} />
    </div>
  );
}

export function MissionSearchResults({ search, state, host, onChange, onMenu, archivedNow }: {
  search: MissionSearch;
  state: ReturnType<typeof useMissionSearch>;
  host: Pick<MissionRowHost, 'identityOf' | 'onPick' | 'currentMissionId' | 'project' | 'projectName' | 'showAvatar'>;
  onChange: (next: MissionSearch) => void;
  onMenu: (result: MissionSearchResult, x: number, y: number) => void;
  /** Archives and restores made since the answer was read. */
  archivedNow: Readonly<Record<string, boolean>>;
}): ReactElement {
  const results = shownResults(state.answer);
  return (
    <div data-mission-search-results="" aria-busy={state.phase === 'loading'}>
      <div className="flex flex-wrap items-center gap-2 px-2 pb-2 pt-1 text-kit-small text-kit-muted-foreground">
        {search.period && <Tag family="sand" label={periodLabel(search.period)} variant="removable" onRemove={() => onChange({ ...search, period: null })} />}
        {search.group && <Tag family="violet" label={search.group.title} variant="removable" onRemove={() => onChange({ ...search, group: null })} />}
        <span role="status">
          {state.phase === 'failed' ? t('missionSearch.failed')
            : state.phase === 'loading' && !state.answer ? t('missionSearch.searching')
              : results.length === 0 ? search.q.trim() ? t('missionSearch.none', { q: search.q.trim() }) : t('missionSearch.noneThen')
                : t(state.answer?.next ? 'missionSearch.countMore' : 'missionSearch.count', { count: results.length })}
        </span>
      </div>
      {state.answer?.indexing && <p className="px-2 pb-2 text-kit-small text-warning">{t('missionSearch.indexing')}</p>}
      {byDay(results, resultMoment).map(({ day, rows }) => (
        <DaySection key={day} day={day}>
          {rows.map((result) => (
            <ResultRow key={result.mission_id} q={search.q} host={host} onMenu={onMenu}
              result={result.mission_id in archivedNow ? { ...result, archived: archivedNow[result.mission_id] } : result} />
          ))}
        </DaySection>
      ))}
      {state.answer?.next && (
        <div className="grid place-items-center pb-3"><Button variant="ghost" size="sm" loading={state.loadingMore} onClick={state.more}>{t('missionList.loadMore')}</Button></div>
      )}
    </div>
  );
}

const MARK = 'bg-transparent font-semibold text-kit-primary-text';

function ResultRow({ result, q, host, onMenu }: {
  result: MissionSearchResult;
  q: string;
  host: Parameters<typeof MissionSearchResults>[0]['host'];
  onMenu: (result: MissionSearchResult, x: number, y: number) => void;
}): ReactElement {
  const identity = host.identityOf(result.agent_name);
  const at = resultMoment(result);
  const typed = q.trim().length;
  const project = result.project && result.project !== host.project ? host.projectName(result.project) : null;
  // What was found, when it is not the title itself.
  const found = result.match === 'id' ? <><mark className={MARK}>{result.mission_id.slice(0, typed)}</mark>{result.mission_id.slice(typed)}</>
    : result.match === 'text' && result.excerpt.length > 0
      ? result.excerpt.map((part, index) => (part.match ? <mark key={index} className={MARK}>{part.text}</mark> : <span key={index}>{part.text}</span>))
      : null;
  return (
    <div data-mission-search-row={result.mission_id} data-mission-archived={result.archived ? '' : undefined} className="relative isolate"
      onContextMenu={(event) => { event.preventDefault(); onMenu(result, event.clientX, event.clientY); }}>
      <MissionLine
        title={missionDisplayTitle({ id: result.mission_id, title: result.title, task_title: result.task_title, mission: result.mission }, t('missionRail.emptyTitle')).slice(0, 200)}
        head={host.showAvatar ? <ActiveAgentAvatar identity={identity} state="idle" size="row" roleBadge={false} /> : undefined}
        about={[identity.label, project].filter(Boolean).join(' · ')}
        selected={result.mission_id === host.currentMissionId}
        end={<span title={formatDateTime(at)}>{formatTime(at)}</span>}
        below={(result.archived || found) && (
          <span className="min-w-0 truncate">{result.archived && t('missionSearch.archived')}{result.archived && found && ' · '}{found}</span>
        )}
        onClick={() => host.onPick(result.mission_id, null)}
      />
    </div>
  );
}
