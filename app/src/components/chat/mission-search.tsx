'use client';

/**
 * The search of the missions list: one field for words and dates, the calendar
 * inside it, and the results by day, archived missions included.
 */

import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { CalendarDays, Search, X } from 'lucide-react';
import { Button, IconButton, Input } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { ListRow, Tag } from '@/components/kit/display';
import { Popover } from '@/components/kit/overlays';
import { Calendar, type CalendarPeriod } from '@/components/kit/tracking';
import { ActiveAgentAvatar } from '@/components/agent-avatar';
import { t } from '@/lib/i18n';
import { formatDate, formatDateTime, formatTime, systemTimeZone } from '@/lib/intl';
import { byDay, dayOf } from '@/lib/mission-list';
import {
  MISSION_SEARCH_DEBOUNCE_MS, fetchMissionSearch, isSearching, periodShortcuts, resultMoment,
  type MissionSearch, type MissionSearchAnswer, type MissionSearchResult,
} from '@/lib/mission-rail-search';
import { missionDisplayTitle } from '@/lib/mission-title';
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

export function MissionSearchField({ search, onChange, onSubmit }: {
  search: MissionSearch;
  onChange: (next: MissionSearch) => void;
  onSubmit: () => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  return (
    <div ref={field} className="min-w-0 flex-1">
      <Input
        type="search"
        size="sm"
        icon={<Search />}
        value={search.q}
        maxLength={500}
        placeholder={t('missionSearch.placeholder')}
        aria-label={t('missionSearch.label')}
        title={t('missionSearch.label')}
        onChange={(event) => onChange({ ...search, q: event.target.value })}
        onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); onSubmit(); } }}
        className={cn('[&::-webkit-search-cancel-button]:hidden', search.q && 'pe-[4.5rem]')}
        end={(
          <span className="flex items-center">
            {search.q && (
              <IconButton size="sm" aria-label={t('missionSearch.clear')} icon={<X />} onClick={() => {
                onChange({ ...search, q: '' });
                field.current?.querySelector('input')?.focus();
              }} />
            )}
            <Popover open={open} onOpenChange={setOpen} title={t('missionSearch.byDate')}
              trigger={<IconButton size="sm" aria-label={t('missionSearch.byDate')} icon={<CalendarDays />} className={cn((open || search.period) && 'text-kit-primary-text')} />}>
              <PeriodPicker value={search.period} onChange={(period) => onChange({ ...search, period })} />
            </Popover>
          </span>
        )}
      />
    </div>
  );
}

/** A day in one click, a period in two; a dot under the days that had missions. */
function PeriodPicker({ value, onChange }: { value: CalendarPeriod | null; onChange: (period: CalendarPeriod) => void }): ReactElement {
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
    <div className="flex w-72 max-w-full flex-col gap-3 max-sm:w-full">
      <div className="flex flex-wrap gap-1.5">
        {periodShortcuts().map(({ key, period }) => {
          const chosen = value?.from === period.from && value.to === period.to;
          return (
            <Button key={key} size="sm" variant={chosen ? 'primary' : 'secondary'} aria-pressed={chosen} onClick={() => onChange(period)}>
              {t(`missionSearch.period.${key}`)}
            </Button>
          );
        })}
      </div>
      <Calendar aria-label={t('missionSearch.byDate')} value={value} onValueChange={onChange} activeDays={days} activeLabel={t('missionSearch.activeDay')}
        max={dayOf(Date.now())} onMonthChange={load} />
    </div>
  );
}

const shortDate = (day: string): string => formatDate(new Date(`${day}T00:00`), { day: 'numeric', month: 'short', ...(day.slice(0, 4) === dayOf(Date.now()).slice(0, 4) ? {} : { year: 'numeric' }) });

export function periodLabel({ from, to }: CalendarPeriod): string {
  return from === to ? shortDate(from) : t('missionSearch.range', { from: shortDate(from), to: shortDate(to) });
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
  const results = [...state.answer?.results ?? []].sort((a, b) => resultMoment(b) - resultMoment(a));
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
  return (
    <div data-mission-search-row={result.mission_id} data-mission-archived={result.archived ? '' : undefined}
      onContextMenu={(event) => { event.preventDefault(); onMenu(result, event.clientX, event.clientY); }}>
      <ListRow
        title={missionDisplayTitle({ id: result.mission_id, title: result.title, task_title: result.task_title, mission: result.mission }, t('missionRail.emptyTitle')).slice(0, 200)}
        titleLines={2}
        subtitleLines={2}
        head={host.showAvatar ? <ActiveAgentAvatar identity={identity} state="idle" size="md" /> : undefined}
        variant={result.mission_id === host.currentMissionId ? 'selected' : 'default'}
        status={result.archived ? <Tag family="sand" label={t('missionSearch.archived')} className="px-2" /> : undefined}
        subtitle={result.match === 'id' ? <><mark className={MARK}>{result.mission_id.slice(0, typed)}</mark>{result.mission_id.slice(typed)}</>
          : result.match === 'text' && result.excerpt.length > 0
            ? result.excerpt.map((part, index) => (part.match ? <mark key={index} className={MARK}>{part.text}</mark> : <span key={index}>{part.text}</span>))
            : [identity.label, project].filter(Boolean).join(' · ')}
        time={<span title={formatDateTime(at)}>{formatTime(at)}</span>}
        onClick={() => host.onPick(result.mission_id, null)}
        className="px-2"
      />
    </div>
  );
}
