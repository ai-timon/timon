'use client';

import { useState, type ReactElement } from 'react';
import { Check, Copy } from 'lucide-react';
import { IconButton } from '@/components/kit/actions/icon-button';
import { copyToClipboard } from '@/lib/clipboard';
import { t } from '@/lib/i18n';

/**
 * A command the user runs THEMSELVES, shown so it can be pasted.
 *
 * Extracted from `setup/page.tsx` when the `WebUI` settings tab needed the
 * same block: the two screens carry the same `tailscale` commands, and a
 * second copy of the widget is a second place for the copy button to drift.
 */
export function CommandToRun({ command, label }: { command: string; label?: string }): ReactElement {
  const [copied, setCopied] = useState(false);
  const name = copied ? t('setupPage.copied') : t('setupPage.copy');
  return (
    <div className="mt-2 w-full min-w-0 space-y-1.5">
      <p className="m-0 text-kit-small text-kit-muted-foreground">{label ?? t('setupPage.runYourself')}</p>
      <div className="flex items-center gap-1 rounded-kit-item bg-kit-surface-sunken pe-1 text-kit-foreground-2">
        <code /* code-font: shell command */ className="min-w-0 flex-1 select-all overflow-x-auto whitespace-nowrap px-3 py-2.5 font-mono text-kit-small font-normal">{command}</code>
        {/* The command stays selectable: a copy the browser refuses is not announced as done. */}
        <IconButton size="sm" icon={copied ? <Check /> : <Copy />} className="text-kit-muted-foreground" aria-label={name}
          onClick={() => void copyToClipboard(command).then(setCopied)} />
      </div>
    </div>
  );
}
