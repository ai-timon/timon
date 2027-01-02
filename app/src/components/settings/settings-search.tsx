'use client';

import type { ComponentProps, ReactElement } from 'react';
import { Search, X } from 'lucide-react';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Input } from '@/components/kit/actions/input';
import { StatePanel } from '@/components/kit/display/state-panel';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { t } from '@/lib/i18n';
import type { SettingsCategoryId, SettingsTab, SettingsTarget } from '@/lib/settings-layout';
import type { SettingsSearchResults } from '@/lib/settings-search';

export function SettingsSearchField({ value, onChange, ...props }: {
  value: string;
  onChange: (value: string) => void;
} & Pick<ComponentProps<'input'>, 'autoFocus' | 'className' | 'onFocus'>): ReactElement {
  return (
    <Input
      {...props}
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={t('settingsSearch.placeholder')}
      aria-label={t('settingsSearch.label')}
      autoComplete="off"
      spellCheck={false}
      icon={<Search />}
      end={value !== '' && <IconButton size="sm" icon={<X />} aria-label={t('settingsSearch.clear')} onClick={() => onChange('')} />}
    />
  );
}

type Hit = { id: string; title: string; description?: string; target: SettingsTarget; row?: string };

/**
 * What the search found, by the place it sits in, in the order of the nav. A
 * result leads to its setting, which is where it is read and changed.
 */
export function SettingsSearchResultsView({
  query,
  results,
  categoryLabel,
  tabLabel,
  rowCopy,
  onOpen,
  onClear,
}: {
  query: string;
  results: SettingsSearchResults;
  categoryLabel: (id: SettingsCategoryId) => string;
  tabLabel: (category: SettingsCategoryId, tab: SettingsTab) => string;
  /** `null` for a row that is gone since the search ran. */
  rowCopy: (key: string) => { label: string; description: string | null } | null;
  /** `row`: the setting to show once there. */
  onOpen: (target: SettingsTarget, row?: string) => void;
  onClear: () => void;
}): ReactElement {
  const count = results.tabs.length + results.rows.length;
  const places = new Map<string, { title: string; hits: Hit[] }>();
  const placeOf = (category: SettingsCategoryId, tab: SettingsTab): Hit[] => {
    const id = `${category}/${tab.id}`;
    const place = places.get(id) ?? { title: `${categoryLabel(category)} › ${tabLabel(category, tab)}`, hits: [] };
    places.set(id, place);
    return place.hits;
  };
  for (const { category, tab, via } of results.tabs) {
    placeOf(category, tab).push({
      id: `${category}/${tab.id}`, title: tabLabel(category, tab), description: via.join(' · ') || undefined, target: { category, tab: tab.id },
    });
  }
  for (const { category, tab, key } of results.rows) {
    const copy = rowCopy(key);
    if (copy) placeOf(category, tab).push({ id: key, title: copy.label, description: copy.description ?? undefined, target: { category, tab: tab.id }, row: key });
  }
  return (
    <>
      <p role="status" className="sr-only">{t('settingsSearch.count', { count })}</p>
      {count === 0 && (
        <StatePanel variant="empty" flat title={t('settingsSearch.empty', { query: query.trim() })} description={t('settingsSearch.tryAnother')}
          head={<Search className="size-6 text-kit-muted-foreground" />} actionLabel={t('settingsSearch.clear')} onAction={onClear} />
      )}
      {Array.from(places, ([id, { title, hits }]) => (
        <SettingsSection key={id} title={title}>
          {hits.map((hit) => (
            <SettingsRow key={hit.id} variant="link" title={hit.title} data-hit={hit.id} onOpen={() => onOpen(hit.target, hit.row)}
              description={hit.description && <span className="line-clamp-2">{hit.description}</span>} />
          ))}
        </SettingsSection>
      ))}
    </>
  );
}
