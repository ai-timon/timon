'use client';

/** The categories of Settings: beside the page, folded to icons, or a page of their own on a phone. */
import { useMemo, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import {
  Award, Bell, Bot, Brain, Cpu, LayoutPanelLeft, MessagesSquare, Mic, MonitorSmartphone, Puzzle, Rocket, Search, Settings, ShieldCheck, Wrench, type LucideIcon,
} from 'lucide-react';
import { IconButton } from '@/components/kit/actions/icon-button';
import { cn } from '@/components/kit/cn';
import { ListRow } from '@/components/kit/display/list-row';
import { NavItem } from '@/components/kit/overlays/nav-item';
import { SettingsNav } from '@/components/kit/settings/settings-nav';
import { useMe } from '@/hooks/use-me';
import { t } from '@/lib/i18n';
import {
  SETTINGS_NAV_GROUPS, type SettingsAccountView, type SettingsCategory, type SettingsCategoryId,
} from '@/lib/settings-layout';
import { useAccountLinks } from '@/lib/use-account-links';
import { SettingsAccountEntry } from './settings-account';
import { categoryLabel } from './settings-labels';

const CATEGORY_ICONS: Readonly<Record<SettingsCategoryId, LucideIcon>> = {
  interface: LayoutPanelLeft,
  notifications: Bell,
  voice: Mic,
  agents: Bot,
  models: Cpu,
  missions: Rocket,
  memory: Brain,
  network: MonitorSmartphone,
  integrations: MessagesSquare,
  tools: Wrench,
  system: Settings,
  security: ShieldCheck,
  plugins: Puzzle,
};

/** A plain click moves Settings; any other (a new tab) keeps what the browser does with a link. */
function plainClick(event: MouseEvent, run: () => void): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  run();
}

export function SettingsCategories({ mode, layout, current, license, className, search, onSearch, onCategory, onAccount }: {
  mode: 'full' | 'rail' | 'page';
  layout: readonly SettingsCategory[];
  /** What is being read; `null` while the page shows search results. */
  current: SettingsCategoryId | SettingsAccountView | null;
  /** Whether this account may open the licence here. */
  license: boolean;
  className?: string;
  /** The field, where there is room for it. Elsewhere a button opens it over the page. */
  search: ReactNode;
  onSearch: () => void;
  onCategory: (id: SettingsCategoryId) => void;
  onAccount: (view: SettingsAccountView) => void;
}): ReactElement {
  // A plugin waiting for the account's answer shows on the account, where it is given.
  const { links } = useAccountLinks({ enabled: Boolean(useMe()?.user) });
  const waiting = links?.filter(({ status }) => status === 'pending').length ?? 0;
  const item = (id: SettingsCategoryId | 'license', label: string, Icon: LucideIcon, onOpen: () => void) => (mode === 'page' ? (
    // The whole screen of a phone: rows a thumb can aim at. None of them is the page on screen.
    <ListRow
      key={id}
      href={`?settings=${id}`}
      title={label}
      head={<span className="flex items-center justify-center text-kit-muted-foreground [&_svg]:size-kit-icon-size"><Icon /></span>}
      className="min-h-kit-touch-target sm:min-h-kit-touch-target"
      onClick={(event) => plainClick(event, onOpen)}
    />
  ) : (
    <NavItem
      key={id}
      href={`?settings=${id}`}
      variant={mode === 'rail' ? 'rail' : 'pinned'}
      icon={<Icon />}
      label={label}
      active={current === id}
      onClick={(event) => plainClick(event, onOpen)}
    />
  ));
  // The layout drops empty categories; a group left without any drops too.
  const groups = useMemo(() => SETTINGS_NAV_GROUPS.flatMap((group) => {
    const categories = layout.filter((category) => group.categories.includes(category.id));
    return categories.length > 0 ? [{ id: group.id, categories }] : [];
  }), [layout]);
  return (
    <SettingsNav
      label={t('settingsPage.categories')}
      variant={mode}
      className={cn('pt-2', className)}
      search={mode === 'full' ? search : (
        mode === 'rail'
          ? <IconButton icon={<Search />} aria-label={t('settingsSearch.label')} title={t('settingsSearch.label')} onClick={onSearch} />
          : <NavItem href="?settings=interface" icon={<Search />} label={t('settingsSearch.label')} className="[--kit-fill:var(--kit-surface-sunken)]"
            onClick={(event) => plainClick(event, onSearch)} />
      )}
      top={<SettingsAccountEntry variant={mode} waiting={waiting} active={mode !== 'page' && current === 'profile'} onSelect={() => onAccount('profile')} />}
      groups={groups.map((group) => ({
        title: t(`settingsDialog.navGroup.${group.id}`),
        items: group.categories.map((category) => item(
          category.id, categoryLabel(category.id), CATEGORY_ICONS[category.id], () => onCategory(category.id),
        )),
      }))}
      footer={license ? item('license', t('session.license'), Award, () => onAccount('license')) : undefined}
    />
  );
}
