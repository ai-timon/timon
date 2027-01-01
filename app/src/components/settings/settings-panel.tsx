'use client';

/**
 * The Settings window, whatever holds it (an island or the dialog): the
 * categories, and the page of the one being read. Its address is the
 * `?settings=<category>[/<tab>]` parameter (see `settings-navigation.ts`); the
 * filing of rows, grafts and plugin panes lives in `settings-layout.ts`.
 *
 * The tabs of a category are the parts of one long page. It lays itself out on
 * its own width, not the screen's: docked in a narrow island it folds its
 * categories to icons, then to a page of their own.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode, type RefObject } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check } from 'lucide-react';
import { LicenseClient } from '@/app/(main)/license/license-client';
import { ProfileClient } from '@/app/(main)/profile/profile-client';
import { cn } from '@/components/kit/cn';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { Skeleton } from '@/components/kit/display/skeleton';
import { AnchorNav } from '@/components/kit/settings/anchor-nav';
import { InlineConfirm } from '@/components/kit/settings/inline-confirm';
import { PageHeader } from '@/components/kit/settings/page-header';
import { SaveBar } from '@/components/kit/settings/save-bar';
import { ScrollFade } from '@/components/kit/settings/scroll-fade';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { useMe } from '@/hooks/use-me';
import { actingUser } from '@/lib/auth';
import { isPageSurfaceAllowed, useCapabilities } from '@/lib/capabilities';
import { t } from '@/lib/i18n';
import { NativeSettingsContext } from '@/lib/plugin-host/settings-graft';
import { holdInPlace } from '@/lib/scroll-hold';
import { settingCopy } from '@/lib/settings-copy';
import { GLOBAL_INSTRUCTIONS_DRAFT } from '@/lib/global-instructions';
import { clearSettingsDrafts, registerSettingsPanel, setSettingsDraft, useSettingsDrafts } from '@/lib/settings-drafts';
import { SETTINGS_RAIL_FROM } from '@/lib/settings-island';
import {
  parseSettingsAccountView, parseSettingsParam, resolveSettingsTarget,
  type SettingsCategory, type SettingsTab, type SettingsTarget,
} from '@/lib/settings-layout';
import { followSettingsScroll, isSettingsScroll, SETTINGS_PARAM, useSettingsNavigation } from '@/lib/settings-navigation';
import { searchSettings, searchTerms } from '@/lib/settings-search';
import { categoryLabel, keywordsOf, tabLabel } from './settings-labels';
import { SettingsCategories } from './settings-categories';
import { SettingsSession } from './settings-account';
import { settingRangeError } from './settings-row';
import { SettingsSearchField, SettingsSearchResultsView } from './settings-search';
import { SettingsSubpageScope, type SettingsSubpage } from './settings-subpage';
import { TabContent } from './settings-tab-content';
import { cancelInlineConfirm } from './use-inline-confirm';
import { useSettingsData } from './use-settings-data';

const DEFAULT_PARAM = 'interface';
/** Widths, in px, from which the categories keep their names, then their icons, beside the page. */
const FULL_FROM = 820;
/** How long the row a search led to stays lit. */
const HIGHLIGHT_MS = 1600;
/** The address follows the reader once they settle on a part. */
const FOLLOW_MS = 250;

type Mode = 'full' | 'rail' | 'page';

/** Centres the save bar on the page, past the width `SettingsNav` takes beside it. */
const BAR_PLACE: Readonly<Record<Mode, string>> = {
  full: 'bottom-6 end-4 start-[248px]',
  rail: 'bottom-6 end-4 start-16',
  page: 'inset-x-2 bottom-4',
};

function useMode(ref: RefObject<HTMLElement | null>): Mode {
  const [mode, setMode] = useState<Mode>('full');
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const read = () => {
      const width = node.clientWidth;
      // Hidden behind another tab it has no width: what it showed stays.
      if (width > 0) setMode(width >= FULL_FROM ? 'full' : width >= SETTINGS_RAIL_FROM ? 'rail' : 'page');
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return mode;
}

const anchorOf = (tab: string): string => `settings-${tab}`;
const tabOfAnchor = (anchor: string): string => anchor.slice('settings-'.length);
/** The one part of Plugins that is no plugin: it shows under their list. */
const isPlugin = (tab: SettingsTab): boolean => !(tab.kind === 'native' && tab.pane === 'developer');

export function SettingsPanel({ remembered, onPlace, escapeRef }: {
  /** Where it stood, when the address does not say: an island outlives the address. */
  remembered?: string | null;
  /** The address of what it shows, each time it changes. */
  onPlace?: (param: string) => void;
  /** What Escape does inside before it closes the dialog around; `false` when there is nothing to leave. */
  escapeRef?: RefObject<(() => boolean) | null>;
}): ReactElement {
  const param = useSearchParams().get(SETTINGS_PARAM) ?? remembered ?? DEFAULT_PARAM;
  const { select, selectAccount } = useSettingsNavigation();
  const data = useSettingsData();
  const { layout, byKey, loading } = data;
  const superadmin = actingUser(useMe())?.is_superadmin === true;
  const caps = useCapabilities();
  const { drafts, answer } = useSettingsDrafts();
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const mode = useMode(root);

  useEffect(registerSettingsPanel, []);
  const place = useRef(onPlace);
  place.current = onPlace;
  useEffect(() => { place.current?.(param); }, [param]);

  const target = useMemo<SettingsTarget>(() => parseSettingsParam(param) ?? { category: 'interface', tab: null }, [param]);
  // `tab`: the part being read. `jump` grows when it was asked for, not scrolled to.
  const [at, setAt] = useState({ param, tab: target.tab, jump: 0 });
  // On a phone the categories come first; a link to a page opens that page.
  const [home, setHome] = useState(param === DEFAULT_PARAM);
  if (at.param !== param) {
    const scrolled = isSettingsScroll(param);
    setAt({ param, tab: scrolled ? at.tab : target.tab, jump: scrolled ? at.jump : at.jump + 1 });
    if (!scrolled) setHome(false);
  }
  // Licence belongs to the superadmin, where the machine shows that page; a
  // pasted `?settings=license` from anyone else (or while the account is still
  // loading) falls back to the categories.
  const licenseAllowed = superadmin && isPageSurfaceAllowed(caps, '/license');
  const parsedView = parseSettingsAccountView(param);
  const view = parsedView === 'license' && !licenseAllowed ? null : parsedView;

  const resolved = resolveSettingsTarget({ ...target, tab: at.tab }, layout);
  const category = resolved?.category ?? null;
  const inPlugins = category?.id === 'plugins';
  // `plugins` alone is their list: falling back to the first one would open a plugin nobody asked for.
  const plugin = inPlugins && resolved && isPlugin(resolved.tab) && at.tab?.replace(/^@timon\//, '') === resolved.tab.id.replace(/^@timon\//, '') ? resolved.tab : null;

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const typed = searchTerms(query).length > 0;
  const searching = typed || (searchOpen && mode !== 'full');
  const stopSearch = useCallback(() => { setQuery(''); setSearchOpen(false); }, []);

  const [lit, setLit] = useState<string | null>(null);
  useEffect(() => {
    if (!lit) return;
    const timer = setTimeout(() => setLit(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [lit]);

  const go = useCallback((next: SettingsTarget, row?: string) => {
    stopSearch();
    setHome(false);
    setLit(row ?? null);
    setAt((now) => ({ ...now, tab: next.tab, jump: now.jump + 1 }));
    select(next);
  }, [select, stopSearch]);

  const [sub, setSub] = useState<SettingsSubpage | null>(null);
  const onSubpage = useCallback((tab: string, page: SettingsSubpage | null) => {
    setSub((now) => page ?? (now?.tab === tab ? null : now));
  }, []);

  // A page and its sub-page share the body: the list comes back where it was left.
  // Followed as it scrolls: once the sub-page is painted, a shorter body has already lost it.
  const scrolledTo = useRef(0);
  const left = useRef<number[]>([]);
  const depth = sub?.depth ?? 0;
  const inSub = depth > 0;
  useLayoutEffect(() => {
    const node = body.current;
    if (!node) return;
    // One place per level: a page may open another, and each comes back where it was.
    if (depth > left.current.length) {
      while (left.current.length < depth) left.current.push(scrolledTo.current);
      node.scrollTop = 0;
    } else if (depth < left.current.length) {
      node.scrollTop = left.current[depth]!;
      left.current.length = depth;
    }
  }, [depth]);

  const tabId = resolved?.tab.id ?? null;
  const firstTab = category?.tabs[0]?.id ?? null;
  const shown = view ?? category?.id ?? null;
  // What was asked for when the jump was made: reading `tabId` live would pull the page along as it is scrolled.
  const wanted = useRef({ tabId, firstTab, lit });
  wanted.current = { tabId, firstTab, lit };
  // Each move is made once: coming back from a sub-page or a search is not one.
  const made = useRef('');
  useEffect(() => {
    const node = body.current;
    const { tabId: part, firstTab: first, lit: row } = wanted.current;
    const move = `${shown}/${at.jump}`;
    if (!node || loading || searching || inSub || made.current === move) return;
    made.current = move;
    // A pane may paint a setting in its own way: its part is then as close as it gets.
    if (row) return holdInPlace(node, () => findRow(node, row) ?? (part ? findById(node, anchorOf(part)) : null), 'center');
    if (part && part !== first) return holdInPlace(node, () => findById(node, anchorOf(part)), 'start');
    node.scrollTop = 0;
  }, [at.jump, shown, loading, searching, inSub]);

  const follow = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(follow.current), [param]);
  const onRead = useCallback((anchor: string) => {
    const tab = tabOfAnchor(anchor);
    setAt((now) => ({ ...now, tab }));
    clearTimeout(follow.current);
    if (category) follow.current = setTimeout(() => followSettingsScroll({ category: category.id, tab }), FOLLOW_MS);
  }, [category]);

  const back = plugin ? () => go({ category: 'plugins', tab: null }) : sub?.onBack ?? null;
  /** Leaves what is on top: a question, the search, a sub-page. */
  const leave = (): boolean => {
    if (answer) answer(false);
    else if (cancelInlineConfirm()) return true;
    else if (searching) stopSearch();
    else if (back) back();
    else return false;
    return true;
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => {
    if (!escapeRef) return;
    escapeRef.current = () => leaveRef.current();
    return () => { escapeRef.current = null; };
  }, [escapeRef]);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
    // A dialog or a menu opened from here is rendered elsewhere, and keeps its own Escape.
    if (!event.currentTarget.contains(event.target as Node)) return;
    if (leave()) { event.preventDefault(); event.stopPropagation(); }
  };

  const results = useMemo(() => (typed ? searchSettings({
    query,
    layout,
    rows: data.listed,
    categoryLabel,
    tabLabel,
    rowCopy: (row) => ({
      label: settingCopy(row.key, 'label', row.label),
      description: settingCopy(row.key, 'description', row.description),
    }),
    rowKeywords: (key) => keywordsOf(`settingsSearch.rowKeywords.${key}`),
    tabKeywords: (id, tab) => keywordsOf(`settingsSearch.tabKeywords.${id}.${tab.id}`),
  }) : null), [typed, query, layout, data.listed]);

  const waiting = Object.entries(drafts).flatMap(([key, value]) => {
    const row = byKey.get(key);
    return row || key === GLOBAL_INSTRUCTIONS_DRAFT ? [{ row, value }] : [];
  });
  const asking = waiting.length > 0 || answer !== null;
  const onDraft = useCallback((key: string, value: string) => {
    const row = byKey.get(key);
    setSettingsDraft(key, row && value === String(row.value) ? null : value);
  }, [byKey]);
  // Settings whose field shows a number it refuses, over a draft that was valid.
  const [refused, setRefused] = useState<ReadonlySet<string>>(new Set());
  const onRefused = useCallback((key: string, on: boolean) => {
    setRefused((now) => {
      if (now.has(key) === on) return now;
      const next = new Set(now);
      if (on) next.add(key); else next.delete(key);
      return next;
    });
  }, []);
  const native = useMemo(
    () => ({ resourceMemory: data.resourceMemory, refresh: data.load, onRefused, includeAdvanced: data.includeAdvanced, revision: data.revision, highlighted: lit }),
    [data.resourceMemory, data.load, onRefused, data.includeAdvanced, data.revision, lit],
  );

  const pane = (tab: SettingsTab): ReactElement => (
    <SettingsSubpageScope tab={tab.id} onChange={onSubpage}>
      <TabContent
        tab={tab}
        dictationEngine={tab.kind === 'native' && tab.pane === 'dictation' ? target.dictationEngine : undefined}
        rows={tab.kind === 'plugin' ? [] : (tab.keys ?? []).flatMap((key) => byKey.get(key) ?? [])}
        updatesEnabled={byKey.get('TIMON_UPDATES_CHECK')?.value !== false}
        drafts={drafts}
        saving={data.saving}
        highlighted={lit}
        onDraft={onDraft}
        onSave={data.save}
        onRefused={onRefused}
        superadmin={superadmin}
        onPluginsChanged={data.loadPlugins}
      />
    </SettingsSubpageScope>
  );

  const toHome = mode === 'page' ? () => setHome(true) : undefined;
  const status = data.saved && (
    <span role="status" className="flex items-center gap-1.5 motion-safe:animate-in motion-safe:fade-in">
      <Check aria-hidden className="size-kit-icon-size-sm text-kit-success" />{t('settingsPage.saved')}
    </span>
  );

  const field = <SettingsSearchField value={query} onChange={setQuery} autoFocus={mode !== 'full'} />;
  const showHome = mode === 'page' && home && !searching;
  const categories = (
    <SettingsCategories
      mode={mode}
      layout={layout}
      current={searching ? null : view ?? category?.id ?? null}
      license={licenseAllowed}
      className={mode === 'page' && asking ? 'pb-24' : undefined}
      search={mode === 'full' ? <SettingsSearchField value={query} onChange={setQuery} className="[--kit-fill:var(--kit-control)]" /> : null}
      onSearch={() => setSearchOpen(true)}
      onCategory={(id) => go({ category: id, tab: null })}
      onAccount={(next) => { stopSearch(); setHome(false); selectAccount(next); }}
    />
  );

  let header: ReactNode;
  let content: ReactNode;
  if (searching) {
    header = <>
      <PageHeader title={t('settingsSearch.results')} onBack={mode === 'full' ? undefined : stopSearch} />
      {mode !== 'full' && <div className="pt-2">{field}</div>}
    </>;
    content = results && !loading && (
      <SettingsSearchResultsView query={query} results={results} categoryLabel={categoryLabel} tabLabel={tabLabel} onOpen={go} onClear={() => setQuery('')}
        rowCopy={(key) => {
          const row = byKey.get(key);
          return row ? { label: settingCopy(row.key, 'label', row.label), description: settingCopy(row.key, 'description', row.description) } : null;
        }} />
    );
  } else if (view) {
    header = sub
      ? <PageHeader title={sub.title ?? sub.parent} parent={sub.title ? sub.parent : undefined} onBack={sub.onBack} />
      : <PageHeader title={t(view === 'profile' ? 'session.account' : 'session.license')} onBack={toHome} />;
    content = (
      <SettingsSubpageScope key={view} tab={view} onChange={onSubpage}>
        {view === 'profile' ? <ProfileClient embedded><SettingsSession /></ProfileClient> : <LicenseClient embedded />}
      </SettingsSubpageScope>
    );
  } else if (loading || !category) {
    header = <PageHeader title={categoryLabel(target.category)} onBack={toHome} />;
    content = <RowsSkeleton />;
  } else if (plugin) {
    header = <PageHeader title={tabLabel('plugins', plugin)} parent={categoryLabel('plugins')} onBack={back ?? undefined} status={status || undefined} />;
    content = pane(plugin);
  } else {
    header = sub
      ? <PageHeader title={sub.title ?? sub.parent} parent={sub.title ? sub.parent : undefined} onBack={sub.onBack} status={status || undefined} />
      : <>
        <PageHeader title={categoryLabel(category.id)} onBack={toHome} status={status || undefined} />
        {!inPlugins && category.tabs.length > 1 && (
          <AnchorNav
            key={category.id}
            className="-mx-3 mt-1"
            label={categoryLabel(category.id)}
            scroller={body}
            anchors={category.tabs.map((tab) => ({ id: anchorOf(tab.id), label: tabLabel(category.id, tab) }))}
            target={tabId ? anchorOf(tabId) : undefined}
            onAnchorChange={onRead}
          />
        )}
      </>;
    content = inPlugins
      ? <PluginsPage category={category} onOpen={(id) => go({ category: 'plugins', tab: id })} pane={pane} />
      : <Parts category={category} only={sub?.tab ?? null} pane={pane} />;
  }

  return (
    <NativeSettingsContext.Provider value={native}>
      <div ref={root} data-settings-panel={mode} onKeyDown={onKeyDown} className={cn('relative flex min-h-0 min-w-0 flex-1 text-kit-foreground', mode === 'page' ? 'bg-kit-surface-0' : 'bg-kit-chrome')}>
        {(mode !== 'page' || showHome) && categories}
        {!showHome && (
          <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col bg-kit-surface-0',
            mode === 'page' ? 'pt-3 [--pad:12px]' : 'mb-2 me-2 rounded-kit-card pt-4 [--pad:24px]')}>
            <div className="shrink-0 px-[var(--pad)]"><div className="mx-auto max-w-[720px]">{header}</div></div>
            {/* One body per page, so that none opens scrolled where another was left. */}
            <ScrollFade key={searching ? 'search' : `${shown}/${plugin?.id ?? ''}`} ref={body} onScroll={(event) => { scrolledTo.current = event.currentTarget.scrollTop; }} className="flex-1 px-[var(--pad)] pb-24 pt-5">
              <div className="mx-auto flex max-w-[720px] flex-col gap-5">{content}</div>
            </ScrollFade>
          </div>
        )}
        {/* Beside the page rather than in it: on a phone the categories replace the page, and what waits must still be answered there. */}
        {asking && (
          <div className={cn('pointer-events-none absolute z-20 flex justify-center', BAR_PLACE[mode])}>
            {answer ? (
              <div className="pointer-events-auto max-w-full rounded-kit-item bg-kit-surface-3 shadow-kit-3">
                <InlineConfirm message={t('confirmDialog.discardChanges')} confirmLabel={t('confirmDialog.discard')}
                  onConfirm={() => answer(true)} onCancel={() => answer(false)} />
              </div>
            ) : (
              <SaveBar className="pointer-events-auto" count={waiting.length} saving={data.savingDrafts}
                blocked={waiting.some(({ row, value }) => row && (refused.has(row.key) || settingRangeError(row, value) !== null))}
                onCancel={clearSettingsDrafts} onSave={() => { void data.saveDrafts(); }} />
            )}
          </div>
        )}
      </div>
    </NativeSettingsContext.Provider>
  );
}

function findById(body: HTMLElement, id: string): HTMLElement | null {
  return Array.from(body.querySelectorAll<HTMLElement>('section[id]')).find((node) => node.id === id) ?? null;
}

function findRow(body: HTMLElement, key: string): HTMLElement | null {
  return Array.from(body.querySelectorAll<HTMLElement>('[data-setting]')).find((node) => node.dataset.setting === key) ?? null;
}

/** The tabs of a category one under the other, or the sub-page of one of them alone. */
function Parts({ category, only, pane }: { category: SettingsCategory; only: string | null; pane: (tab: SettingsTab) => ReactElement }): ReactElement {
  const single = category.tabs.length === 1;
  return (
    <div className="flex flex-col gap-12">
      {category.tabs.map((tab) => (
        // Hidden rather than gone: the list a sub-page comes from keeps what it read.
        <section key={tab.id} id={anchorOf(tab.id)} aria-label={tabLabel(category.id, tab)} hidden={only !== null && only !== tab.id} className={cn('min-w-0 flex-col gap-5', (only === null || only === tab.id) && 'flex')}>
          {!single && only === null && <h2 aria-hidden="true" className="text-kit-title text-kit-foreground">{tabLabel(category.id, tab)}</h2>}
          {pane(tab)}
        </section>
      ))}
    </div>
  );
}

/** Plugins can be many: a list of them, each on its own page, then what rules them all. */
function PluginsPage({ category, onOpen, pane }: { category: SettingsCategory; onOpen: (id: string) => void; pane: (tab: SettingsTab) => ReactElement }): ReactElement {
  const plugins = category.tabs.filter(isPlugin);
  const others = category.tabs.filter((tab) => !isPlugin(tab));
  return (
    <>
      {plugins.length > 0 && (
        <SettingsSection aria-label={categoryLabel('plugins')}>
          {plugins.map((tab) => <SettingsRow key={tab.id} variant="link" title={tabLabel('plugins', tab)} onOpen={() => onOpen(tab.id)} />)}
        </SettingsSection>
      )}
      {others.map((tab) => <section key={tab.id} id={anchorOf(tab.id)} aria-label={tabLabel('plugins', tab)}>{pane(tab)}</section>)}
    </>
  );
}

function RowsSkeleton(): ReactElement {
  return (
    <div aria-busy="true" className="flex flex-col gap-1 rounded-kit-card bg-kit-surface-1 p-1">
      {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-14 w-full rounded-kit-item" />)}
    </div>
  );
}
