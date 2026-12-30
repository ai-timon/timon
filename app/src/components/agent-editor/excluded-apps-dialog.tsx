'use client';

/**
 * The applications a computer shared with another machine never lets it drive, edited in a dialog so no list
 * stays painted on the page. The machines package draws it through `@timon/system`; an agent on this computer
 * has one level for the whole computer (`computer-use-level.tsx`) and no such list.
 */
import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { t } from '@/lib/i18n';

/** The exclusions, edited on a copy: nothing changes until Save. */
export function ExcludedAppsDialog({ initial, onCancel, onSave }: {
  initial: readonly string[];
  onCancel: () => void;
  onSave: (next: string[]) => void;
}): React.ReactElement {
  const [list, setList] = useState<string[]>([...initial]);
  const [text, setText] = useState('');
  const add = (): void => {
    const name = text.trim();
    setText('');
    if (!name || list.some((app) => app.toLowerCase() === name.toLowerCase())) return;
    setList([name, ...list]);
  };
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onCancel(); }}>
      <DialogContent className="sm:max-w-lg" data-computer-use-excluded-dialog="">
        <DialogHeader>
          <DialogTitle>{t('editPage.computerAllAppsExcluded')}</DialogTitle>
          <DialogDescription>{t('editPage.computerAllAppsExcludedDescription')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
              placeholder={t('editPage.computerAllAppsExcludedAdd')}
              aria-label={t('editPage.computerAllAppsExcludedAdd')}
              className="h-8 min-w-0 flex-1 rounded-md bg-field px-2.5 text-[12.5px] outline-none placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring [@media_(pointer:coarse)]:text-[16px]"
              data-computer-use-excluded-input
            />
            <Button type="button" size="sm" variant="outline" className="h-8" onClick={add} disabled={!text.trim()}>
              {t('editPage.computerAllAppsExcludedAddButton')}
            </Button>
          </div>
          <ul className="flex max-h-72 flex-wrap gap-1.5 overflow-y-auto" data-computer-use-excluded-list>
            {list.map((app) => (
              <li key={app} data-computer-use-excluded-app={app} className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-[12px]">
                <span className="[overflow-wrap:anywhere]">{app}</span>
                <button
                  type="button"
                  onClick={() => setList(list.filter((entry) => entry !== app))}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label={t('editPage.computerAppsRemove', { app })}
                >
                  <X className="size-3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onCancel}>{t('editPage.computerAllAppsExcludedCancel')}</Button>
          <Button type="button" onClick={() => onSave(list)} data-computer-use-excluded-save>{t('editPage.computerAllAppsExcludedSave')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
