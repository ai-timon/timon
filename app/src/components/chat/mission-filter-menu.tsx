'use client';

/**
 * The filter menu of the missions list: one panel under the search field and as
 * wide as it, which the calendar takes over in place of the choices.
 */

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Filter } from 'lucide-react';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { IconButton } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { KIT_FOCUS_INSET } from '@/components/kit/states';
import { t } from '@/lib/i18n';
import { MENU_FOLLOWS } from '@/lib/menu-colours';
import type { MissionSearch } from '@/lib/mission-rail-search';
import { NativeViewCover } from '@/lib/native-view-cover';
import { PeriodPicker } from './mission-search';

const ITEM = cn(
  'group flex min-h-kit-control-height w-full cursor-pointer select-none items-center gap-2.5 rounded-kit-item px-3 text-start text-kit-ui text-kit-foreground-2',
  'data-[highlighted]:bg-kit-surface-4 data-[highlighted]:text-kit-foreground data-[disabled]:cursor-not-allowed data-[disabled]:opacity-kit-disabled kit-coarse:min-h-kit-touch-target',
  KIT_FOCUS_INSET,
);
const PICTO = 'size-kit-icon-size shrink-0';
const GAP = 8;

/** The width of the field, and how far its end is from the end of the button, which the menu hangs from. */
type Place = { width: number; offset: number };

function placeUnder(button: HTMLElement | null): Place | null {
  const field = button?.closest('[data-mission-search-field]')?.getBoundingClientRect();
  if (!button || !field) return null;
  const own = button.getBoundingClientRect();
  return { width: field.width, offset: getComputedStyle(button).direction === 'rtl' ? field.left - own.left : own.right - field.right };
}

export function FilterMenu({ filtered, search, onSearch, children }: {
  filtered: boolean;
  search: MissionSearch;
  onSearch: (next: MissionSearch) => void;
  children: ReactNode;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const [calendar, setCalendar] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const title = useId();
  /** Coming back from the calendar, the focus returns to the item that opened it. */
  const back = useRef(false);
  const change = (next: boolean) => {
    if (next) {
      setPlace(placeUnder(button.current));
      setCalendar(false);
    }
    setOpen(next);
  };
  return (
    <Dropdown.Root open={open} onOpenChange={change}>
      <Dropdown.Trigger asChild>
        <IconButton ref={button} size="sm" aria-label={t('missionRail.filter')} icon={(
          <span className="relative flex">
            <Filter />
            {filtered && <span data-filter-dot className="absolute -end-1 -top-1 size-1.5 rounded-full bg-kit-primary" />}
          </span>
        )} />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content data-mission-filter="" align="end" alignOffset={place?.offset ?? 0} sideOffset={12} collisionPadding={GAP} style={{ width: place?.width }}
          className={cn(
            // Wide enough for a week of the calendar, whatever the width of the list.
            'z-50 min-w-60 max-w-[min(24rem,calc(100vw-1rem))] overflow-y-auto rounded-kit-menu bg-kit-surface-3 p-1 text-kit-ui text-kit-foreground shadow-kit-2 outline-none',
            'max-h-[min(36rem,var(--radix-dropdown-menu-content-available-height))]',
          )}
          // A month of buttons is no list of menu items.
          {...(calendar ? { role: 'dialog', 'aria-labelledby': title, 'aria-orientation': undefined } : {})}>
          <NativeViewCover />
          {calendar ? (
            <ByDate titleId={title} onBack={() => { back.current = true; setCalendar(false); }}>
              <PeriodPicker value={search.period} onChange={(period, inOneGo) => {
                onSearch({ ...search, period });
                // It lies over the results: a day may still become a period, a shortcut is the whole answer.
                if (inOneGo) setOpen(false);
              }} />
            </ByDate>
          ) : (
            <div className="flex flex-col gap-2">
              <Dropdown.Item data-mission-by-date="" aria-haspopup="dialog" className={ITEM}
                ref={(item) => { if (item && back.current) { back.current = false; item.focus(); } }}
                onKeyDown={(event) => { if (event.key === 'ArrowRight') setCalendar(true); }}
                onSelect={(event) => { event.preventDefault(); setCalendar(true); }}>
                <CalendarDays aria-hidden="true" className={PICTO} />
                <span className="min-w-0 flex-1 truncate">{t('missionSearch.byDate')}</span>
                <ChevronRight aria-hidden="true" className={cn(PICTO, 'text-kit-muted-foreground rtl:rotate-180', MENU_FOLLOWS)} />
              </Dropdown.Item>
              {children}
            </div>
          )}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

function ByDate({ titleId, onBack, children }: { titleId: string; onBack: () => void; children: ReactNode }): ReactElement {
  const picker = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { picker.current?.querySelector('button')?.focus(); }, []);
  // The menu takes the letters and the Tab key for its items; here they belong to the calendar. Escape still closes it.
  const keep = (event: KeyboardEvent) => { if (event.key !== 'Escape') event.stopPropagation(); };
  return (
    <div onKeyDown={keep}>
      <button type="button" data-mission-filter-back="" aria-label={`${t('kitOverlays.back')}: ${t('missionSearch.byDate')}`} onClick={onBack}
        className={cn(ITEM, 'font-semibold kit-hover:bg-kit-surface-4 kit-hover:text-kit-foreground')}>
        <ChevronLeft aria-hidden="true" className={cn(PICTO, 'rtl:rotate-180')} />
        <span id={titleId} className="min-w-0 truncate">{t('missionSearch.byDate')}</span>
      </button>
      <div ref={picker} className="px-2 pb-2 pt-1">{children}</div>
    </div>
  );
}

export function FilterGroup({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <Dropdown.Group>
      <Dropdown.Label className="px-3 pb-0.5 pt-1.5 text-kit-micro text-kit-muted-foreground">{label}</Dropdown.Label>
      {children}
    </Dropdown.Group>
  );
}

/** The mark at the end, as in every menu of the kit; the menu stays open for the next choice. */
function Chosen({ label }: { label: string }): ReactElement {
  return <>
    <span className="min-w-0 flex-1 truncate">{label}</span>
    <Dropdown.ItemIndicator><Check aria-hidden="true" className={PICTO} /></Dropdown.ItemIndicator>
  </>;
}

export function Choice({ value, label, mark }: { value: string; label: string; mark?: Record<string, string> }): ReactElement {
  return <Dropdown.RadioItem value={value} {...mark} onSelect={(event) => event.preventDefault()} className={ITEM}><Chosen label={label} /></Dropdown.RadioItem>;
}

export function Toggle({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled: boolean; onChange: (on: boolean) => void }): ReactElement {
  return (
    <Dropdown.CheckboxItem checked={checked} disabled={disabled} onSelect={(event) => event.preventDefault()} onCheckedChange={(on) => onChange(on === true)} className={ITEM}>
      <Chosen label={label} />
    </Dropdown.CheckboxItem>
  );
}
