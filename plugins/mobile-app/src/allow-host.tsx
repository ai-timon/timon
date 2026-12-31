/**
 * A host of this package's manifest that Timon still refuses: the administrator
 * allows it here, in Timon's own dialog, instead of going to Marketplace.
 */
import { createElement, Fragment, useState, type ReactElement } from 'react';
import { PluginPermissionDialog } from '@timon/system';
import { Button } from '@timon/ui';
import { ACTION } from './parts.js';
import { PLUGIN } from './scope.js';
import { t } from './strings.js';

export function AllowHost({ host, onAllowed }: { host: string; onAllowed: () => void }): ReactElement {
  const [asked, setAsked] = useState(false);
  const [target] = useState(() => ({
    plugin: { id: PLUGIN, label: t('mobileApp.switch'), builtin: true, signed: true, source: 'bundled' as const },
    scope: { kind: 'http:outbound' as const, host },
  }));
  return (
    <>
      <Button type="button" size="sm" className={ACTION} aria-haspopup="dialog" onClick={() => setAsked(true)}>{t('mobileApp.allowHost', { host })}</Button>
      <PluginPermissionDialog target={asked ? target : null} onClose={() => setAsked(false)} onResolved={onAllowed} />
    </>
  );
}
