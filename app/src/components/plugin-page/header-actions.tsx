'use client';

/**
 * What stands at the right of a plugin's name: the one main action, then "…"
 * with its app and what stops or removes the plugin. A plugin turned off has a
 * single gesture, turning it on, unless the person has its app; the word
 * beside its name says why.
 */
import type { ReactElement } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppWindow, Loader2, MoreHorizontal, Power, Trash2 } from 'lucide-react';
import type { MarketplacePageValue } from '@/components/marketplace/marketplace-context';
import type { PluginsArea } from '@/components/plugins-area/area-data';
import { standing } from '@/components/plugins-area/view-row';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { t } from '@/lib/i18n';
import { canUninstallPlugin } from '@/lib/plugin-uninstall';
import type { PluginView } from '@/lib/plugin-view';
import { PLUGINS_INSTALLED } from '@/lib/plugins-routes';
import { primaryAction, type PageModel } from './model';
import { pluginAppLabel, type PluginApp } from './plugin-app';
import { useHasSettings } from './settings-tab';
import { useUninstall } from './uninstall-row';

export type ActionsProps = {
  model: PageModel;
  page: MarketplacePageValue | null;
  view: PluginView | null;
  area: PluginsArea | null;
  app: PluginApp;
  onSettings: () => void;
};

/** A menu entry a finger can hit. */
const TOUCH = 'max-[900px]:min-h-10 [@media_(pointer:coarse)]:min-h-10';

/** The daemon lets this viewer turn the plugin on or off: neither a core module nor a refused one. */
function canToggle(view: PluginView, area: PluginsArea): boolean {
  return area.toggle !== undefined && !view.card.locked && view.state !== 'blocked';
}

/** Beside the name, only when the plugin does not simply run. */
export function StandingWord({ view }: { view: PluginView | null }): ReactElement | null {
  if (!view?.installed) return null;
  const word = view.card.locked ? { key: 'pluginsArea.pieces.alwaysOn', tone: 'text-muted-foreground' } : standing(view);
  return word && (
    <span className={`rounded-full bg-muted px-2.5 py-0.5 text-[12.5px] font-medium tracking-normal ${word.tone}`} data-testid="page-standing">
      {t(word.key)}
    </span>
  );
}

/**
 * The plugin's own entries only while it is on. The app's stands whatever
 * became of the plugin, turned off, refused or gone: it is how the app is
 * removed.
 */
export function PageMenu({ model, view, area, app }: Pick<ActionsProps, 'model' | 'view' | 'area' | 'app'>): ReactElement | null {
  const router = useRouter();
  const uninstall = useUninstall({
    pluginId: model.id,
    name: model.name,
    onRemoved: () => { router.push(PLUGINS_INSTALLED); void area?.reload().catch(() => {}); },
  });
  const on = area !== null && view?.installed && view.card.enabled === true ? { area, view, installed: view.installed } : null;
  const stops = on !== null && canToggle(on.view, on.area);
  const removes = on !== null && on.area.canInstall && canUninstallPlugin(on.installed);
  if (!stops && !removes && !app.view) return null;
  const busy = uninstall.busy || area?.busy === model.id;
  return (
    <>
      {/* Not modal: an item opens a dialog, which a modal menu would leave unclickable while it closes. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="bg-card text-muted-foreground"
            disabled={busy}
            aria-label={t('pluginsPlugin.more', { name: model.name })}
            title={t('pluginsPlugin.more', { name: model.name })}
            data-testid="page-more"
          >
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : <MoreHorizontal aria-hidden />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          {app.view && (
            <DropdownMenuItem className={TOUCH} onSelect={app.open} data-testid="page-app">
              <AppWindow aria-hidden />
              {t(pluginAppLabel(app))}
            </DropdownMenuItem>
          )}
          {stops && (
            <DropdownMenuItem className={TOUCH} onSelect={() => area?.toggle?.(model.id, false)} data-testid="page-turn-off">
              <Power aria-hidden />
              {t('pluginsArea.losses.disable')}
            </DropdownMenuItem>
          )}
          {removes && (
            <DropdownMenuItem variant="destructive" className={TOUCH} onSelect={() => void uninstall.ask()} data-testid="page-remove">
              <Trash2 aria-hidden />
              {t('pluginsPage.uninstall.action')}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {uninstall.dialog}
    </>
  );
}

export function Actions({ model, page, view, area, app, onSettings }: ActionsProps): ReactElement {
  const hasSettings = useHasSettings(view);
  const canManage = page ? page.canManage : area?.canInstall === true;
  const action = primaryAction(model, page, canManage);
  const reading = page ? page.busy === 'install' || page.busy === 'update' : area?.staging === model.id;
  const here = area && view?.installed ? view : null;
  const on = here?.card.enabled === true;
  const turnsOn = here !== null && area !== null && !on && canToggle(here, area);
  const turning = here !== null && area?.busy === here.id;
  return (
    <div className="flex shrink-0 flex-col items-end gap-1.5 max-[680px]:items-start">
      <div className="flex flex-wrap items-center gap-2">
        {action === 'open' && model.route && (
          <Button asChild>
            <Link href={model.route} data-testid="page-open">{t('pluginsPlugin.open', { name: model.name })}</Link>
          </Button>
        )}
        {(action === 'install' || action === 'update') && (
          <Button
            type="button"
            variant={turnsOn ? 'secondary' : 'default'}
            disabled={reading}
            onClick={action === 'install' ? page?.install : page?.update ? page.updateNow : () => area?.update(model.id)}
            data-testid={action === 'update' ? 'page-update' : 'page-install'}
          >
            {reading && <Loader2 className="animate-spin" aria-hidden />}
            {action === 'update' && model.update ? t('pluginsPage.discover.updateTo', { version: model.update.version }) : t('pluginsPage.discover.install')}
          </Button>
        )}
        {action === null && on && hasSettings && (
          <Button type="button" onClick={onSettings} data-testid="page-settings">{t('pluginsPlugin.tabs.settings')}</Button>
        )}
        {turnsOn && (
          <Button type="button" disabled={turning} onClick={() => area?.toggle?.(here.id, true)} data-testid="page-turn-on">
            {turning && <Loader2 className="animate-spin" aria-hidden />}
            {t('pluginsPlugin.turnOn')}
          </Button>
        )}
        <PageMenu model={model} view={view} area={area} app={app} />
      </div>
      {model.update?.asksMore && (
        <span className="text-[12px] text-warning">{t('pluginsPage.discover.updateAsksMore')}</span>
      )}
    </div>
  );
}
