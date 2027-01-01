'use client';

import dynamic from 'next/dynamic';
import type { BundledClientPlugin } from './types';
import { ResourceMemoryPresets } from './settings/resource-memory-presets';
import { CONFIRM_DIALOG_SLOT, DIRECTORY_PICKER_SLOT, NOTICE_CARD_SLOT, NOTICES_SLOT } from '@/lib/plugin-host/slots';
import { ProductConfirmDialog } from '@/components/confirm-dialog/confirm-dialog';
import { ProductNoticeCard } from '@/components/notices/notices-host';
import { ScheduledNotices } from '@/components/notices/scheduled-notices';
import { ConfirmEmailNotice } from '@/components/notices/confirm-email-notice';
import { LicenseNotices } from '@/components/notices/license-notices';
import { confirmAction } from '@/components/confirm-dialog/confirm-dialog-context';
import { loadSettingsDialog } from '@/components/settings/settings-dialog-load';
import { isPageSurfaceAllowed } from '@/lib/capabilities';
import { t } from '@/lib/i18n';
import { activateIslandTab } from '@/lib/island-bus';
import { ISLAND_ICON_SETTINGS } from '@/lib/island-tab-icons';
import { askDiscardSettingsDrafts, clearSettingsDrafts, hasSettingsDrafts } from '@/lib/settings-drafts';
import { parseSettingsIslandParams, SETTINGS_AT_MAX, SETTINGS_ISLAND_KEY, SETTINGS_RAIL_FROM } from '@/lib/settings-island';
import { forgetSettingsAddress } from '@/lib/settings-navigation';

// The panel and its ~20 panes load with the first opening (docs/BUNDLE-SIZE.md).
const SettingsIsland = dynamic(() => loadSettingsDialog().then((m) => m.SettingsIsland), { ssr: false });

// Loaded on demand (docs/BUNDLE-SIZE.md): only a folder request paints it.
const ProductDirectoryBrowser = dynamic(() => import('@/components/directory-browser').then((m) => m.ProductDirectoryBrowser), { ssr: false });

export const coreSettingsClient: BundledClientPlugin = {
  module: '@timon/settings',
  apply(ctx) {
    // Same curtain as the gear. Without it the host of `?settings=` still gates
    // what it opens, but an island could be restored from a stored layout.
    if (isPageSurfaceAllowed(ctx.caps, '/settings')) {
      ctx.register({
        slot: 'island.content',
        key: SETTINGS_ISLAND_KEY,
        island: {
          title: t('nav.settings'),
          icon: ISLAND_ICON_SETTINGS,
          parseParams: parseSettingsIslandParams,
          params: {
            at: { type: 'string', maxLength: SETTINGS_AT_MAX, description: 'Where Settings stands, as `?settings=` writes it: `<category>` or `<category>/<tab>`. Absent: the first page.' },
          },
          // One Settings per workspace, moved rather than opened twice.
          singletonBy: [],
          // What is being read or typed survives another tab brought forward.
          keepMounted: true,
          popupSize: { width: 1000, height: 820 },
          // The colour around the page, or the page's own once it has the whole width.
          fill: (width) => (width >= SETTINGS_RAIL_FROM ? 'var(--kit-chrome)' : 'var(--kit-surface-0)'),
          minWidth: 320,
          minHeight: 280,
          beforeClose: (_params, tabId) => {
            if (!hasSettingsDrafts()) return true;
            // The question is asked inside: a folded popup, or a tab behind another, comes forward first.
            activateIslandTab(tabId);
            return askDiscardSettingsDrafts(() => confirmAction({
              title: t('confirmDialog.discardChanges'),
              confirmLabel: t('confirmDialog.discard'),
              destructive: true,
            }));
          },
          onClose: () => {
            clearSettingsDrafts();
            forgetSettingsAddress();
          },
        },
      }, SettingsIsland);
    }
    ctx.register({ slot: 'settings.resources' }, ResourceMemoryPresets);
    // Default occupant of `directory.picker` (a boot slot, TIM-0136): the folder
    // browser of the active machine's daemon, the route this module serves. A
    // plugin that takes the slot replaces it in Settings, projects and agents at
    // once; with the slot empty, each host still paints the product's browser.
    ctx.register({ slot: DIRECTORY_PICKER_SLOT, fallback: true }, ProductDirectoryBrowser);
    // Default occupant of `confirm.dialog` (a boot slot, TODO #781): every
    // confirmation of the app. Not loaded on demand: the host in the root
    // layout already imports it, for the empty slot.
    ctx.register({ slot: CONFIRM_DIALOG_SLOT, fallback: true }, ProductConfirmDialog);
    // Default occupant of `notices.card` (a boot slot, docs/NOTICES.md): every
    // bottom-left card. The host in the root layout already imports it.
    ctx.register({ slot: NOTICE_CARD_SLOT, fallback: true }, ProductNoticeCard);
    // The product's scheduled cards: a star on GitHub the day after the first
    // opening, the community on Discord three days after (`afterDays`).
    ctx.register({ slot: NOTICES_SLOT, key: 'scheduled' }, ScheduledNotices);
    // An account whose address was never confirmed: no reset code reaches it.
    ctx.register({ slot: NOTICES_SLOT, key: 'confirm-email' }, ConfirmEmailNotice);
    // What the licence has to say (paid features paused, a refused licence, a
    // late payment, its end), in place of the former top banner. Data, like
    // every source's cards: the occupant of `notices.card` paints them
    // (ids `license-*`), so a plugin rewords or restyles them there.
    ctx.register({ slot: NOTICES_SLOT, key: 'license' }, LicenseNotices);
  },
};
