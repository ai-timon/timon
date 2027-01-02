'use client';

/** The vault in Settings: its one row among the security settings, then the page of its secrets. */
import { useRef } from 'react';
import { FileUp, Maximize2, Plus, Search } from 'lucide-react';
import { Button } from '@/components/kit/actions/button';
import { IconButton } from '@/components/kit/actions/icon-button';
import { Input } from '@/components/kit/actions/input';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { PaneNote, PaneSkeleton } from '@/components/settings/settings-pane';
import { t } from '@/lib/i18n';
import type { ItemAlert, VaultItem } from '@/lib/secrets-vault-view';
import { alertTag, Tile, useSlashSearch } from './secret-list';

export function VaultRow({ items, loading, onOpen }: { items: VaultItem[]; loading: boolean; onOpen: () => void }): React.ReactElement {
  const alerts = items.filter((i) => i.alert).length;
  return (
    <SettingsSection>
      <SettingsRow
        variant="link"
        data-vault-open
        title={t('secretsPage.title')}
        description={loading
          ? t('common.loading')
          : [t('secretsPage.vault.count', { count: items.length }), alerts > 0 && t('secretsPage.vault.countToCheck', { count: alerts })].filter(Boolean).join(' · ')}
        onOpen={onOpen}
      />
    </SettingsSection>
  );
}

/** Advice reads quieter than what blocks. */
function tone(alert: ItemAlert): string {
  if (alert.kind === 'unusable' || alert.kind === 'expired') return 'text-kit-destructive';
  if (alert.kind === 'unused' || alert.kind === 'stale') return 'text-kit-muted-foreground';
  return 'text-kit-warning';
}

export function VaultSettingsList({ items, query, onQuery, loading, empty, onOpen, onNew, onImport, onExpand, sentence, picker }: {
  items: VaultItem[];
  query: string;
  onQuery: (query: string) => void;
  loading: boolean;
  /** The vault holds nothing yet. */
  empty: boolean;
  onOpen: (item: VaultItem) => void;
  onNew: () => void;
  onImport: () => void;
  /** Opens the full page, which no menu lists. */
  onExpand: () => void;
  sentence: (item: VaultItem) => string;
  picker: React.ReactNode;
}): React.ReactElement {
  const search = useRef<HTMLInputElement>(null);
  useSlashSearch(search);
  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Input
              ref={search}
              type="search"
              icon={<Search />}
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder={t('secretsPage.vault.search')}
              aria-label={t('secretsPage.vault.search')}
            />
          </div>
          <IconButton icon={<FileUp />} className="text-kit-muted-foreground" title={t('secretsPage.import.button')} aria-label={t('secretsPage.import.button')} onClick={onImport} data-secrets-import-open />
          <IconButton icon={<Maximize2 />} className="text-kit-muted-foreground" title={t('secretsPage.vault.expand')} aria-label={t('secretsPage.vault.expand')} onClick={onExpand} data-secrets-expand />
          <Button variant="primary" icon={<Plus />} onClick={onNew}>{t('secretsPage.new')}</Button>
        </div>
        {picker}
      </div>
      {loading ? <PaneSkeleton rows={4} />
        : empty ? <PaneNote>{t('secretsPage.empty')}</PaneNote>
          : items.length === 0 ? <PaneNote role="status">{t('secretsPage.noMatch')}</PaneNote>
            : (
              <SettingsSection>
                {items.map((item) => (
                  <SettingsRow
                    key={item.row.id}
                    variant="link"
                    data-secret-item={item.row.name}
                    head={<Tile name={item.row.name} />}
                    title={item.row.name}
                    description={sentence(item)}
                    control={item.alert ? () => <span className={`whitespace-nowrap text-kit-small ${tone(item.alert!)}`}>{alertTag(item.alert!)}</span> : undefined}
                    onOpen={() => onOpen(item)}
                  />
                ))}
              </SettingsSection>
            )}
    </>
  );
}
