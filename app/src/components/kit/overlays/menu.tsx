'use client';

import { useId, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { t } from '@/lib/i18n';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FOCUS_INSET } from '../states';
import { Popover, type Point, type PopoverProps } from './popover';

export interface MenuEntry {
  label: string;
  icon?: ReactNode;
  shortcut?: ReactNode;
  keyShortcuts?: string;
  checked?: boolean;
  danger?: boolean;
  disabledReason?: string;
  onSelect?: (checked?: boolean) => void;
  submenu?: MenuGroup[];
}

export interface MenuGroup {
  title?: string;
  items: MenuEntry[];
}

export interface MenuProps extends Omit<PopoverProps, 'children'> {
  groups: MenuGroup[];
}

function Entries({ groups, choose, back }: { groups: MenuGroup[]; choose: (entry: MenuEntry) => void; back?: () => void }) {
  const id = useId();
  const prefix = useRef({ text: '', time: 0 });
  // Chromium can carry :focus-visible from the trigger across a scripted
  // focus move. A pointer highlight should only get the fill.
  const [pointer, setPointer] = useState(false);
  const focus = cn(KIT_FOCUS_INSET, pointer && 'focus-visible:outline-0');
  return (
    <div className="flex flex-col gap-4 sm:gap-2" onPointerMove={event => {
      if (event.pointerType !== 'mouse') return;
      setPointer(true);
      if (event.target instanceof Element) event.target.closest<HTMLElement>('[role^="menuitem"]')?.focus({ preventScroll: true });
    }} onKeyDownCapture={() => setPointer(false)} onKeyDown={event => {
      if (event.defaultPrevented) return;
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]'));
      const index = items.findIndex(item => item === event.target);
      const key = event.key;
      if (key === 'ArrowLeft' && back) { event.preventDefault(); back(); return; }
      if (!items.length) return;
      let next = index;
      if (key === 'ArrowDown') next++;
      else if (key === 'ArrowUp') next--;
      else if (key === 'Home') next = 0;
      else if (key === 'End') next = items.length - 1;
      else if (key.length === 1 && key !== ' ' && !event.ctrlKey && !event.altKey && !event.metaKey) {
        const letter = key.toLocaleLowerCase();
        const previous = prefix.current;
        const text = event.timeStamp - previous.time < 500 && previous.text !== letter ? previous.text + letter : letter;
        prefix.current = { text, time: event.timeStamp };
        const candidates = [...items.slice(index + 1), ...items.slice(0, index + 1)];
        candidates.find(item => item.dataset.label?.toLocaleLowerCase().startsWith(text))?.focus();
        return;
      } else return;
      event.preventDefault();
      items[(next + items.length) % items.length]?.focus();
    }}>
      {back && <button type="button" role="menuitem" tabIndex={-1} data-label={t('kitOverlays.back')}
        className={cn('flex h-kit-touch-target items-center gap-2.5 rounded-kit-item px-3 text-kit-ui focus:bg-kit-surface-4 kit-hover:bg-kit-surface-4 sm:h-kit-control-height kit-coarse:min-h-kit-touch-target', focus)} onClick={back}>
        <ChevronLeft className="size-kit-icon-size" />{t('kitOverlays.back')}
      </button>}
      {groups.map((group, i) => (
        <div key={i} role="group" aria-labelledby={group.title ? id + i : undefined} className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:gap-0.5">
          {group.title && <div id={id + i} className="px-3 pb-0.5 pt-1.5 text-kit-micro text-kit-muted-foreground">{group.title}</div>}
          {group.items.map((entry, j) => {
            const reason = id + i + '-' + j;
            return (
              <button type="button" key={j} tabIndex={-1} data-label={entry.label}
                role={entry.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={entry.checked}
                aria-haspopup={entry.submenu ? 'menu' : undefined} aria-keyshortcuts={entry.keyShortcuts}
                aria-disabled={!!entry.disabledReason || undefined} aria-describedby={entry.disabledReason ? reason : undefined}
                onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ' || (event.key === 'ArrowRight' && entry.submenu)) {
                    event.preventDefault();
                    choose(entry);
                  }
                }}
                onClick={() => choose(entry)}
                className={cn('group flex min-h-kit-touch-target w-full items-center gap-2.5 rounded-kit-item px-3 text-left text-kit-ui focus:bg-kit-surface-4 kit-hover:bg-kit-surface-4 kit-press:bg-[color:color-mix(in_srgb,var(--kit-surface-4),var(--kit-foreground)_var(--kit-state-press))] sm:min-h-kit-control-height kit-coarse:min-h-kit-touch-target',
                  entry.danger ? 'text-kit-destructive' : 'text-kit-foreground-2 focus:text-kit-foreground kit-hover:text-kit-foreground',
                  entry.disabledReason && 'py-1.5', focus, KIT_DISABLED)}>
                {entry.icon && <span aria-hidden="true" className="shrink-0 [&_svg]:size-kit-icon-size">{entry.icon}</span>}
                <span className="min-w-0 flex-1 break-words">{entry.label}{entry.disabledReason && <span id={reason} className="block text-kit-small">{entry.disabledReason}</span>}</span>
                {entry.shortcut && <span className="hidden text-kit-micro text-kit-muted-foreground group-active:text-kit-foreground-2 sm:block">{entry.shortcut}</span>}
                {entry.checked && <Check aria-hidden="true" className="size-kit-icon-size shrink-0" />}
                {entry.submenu && <ChevronRight aria-hidden="true" className="size-kit-icon-size shrink-0 text-kit-muted-foreground group-hover:text-current group-focus:text-current" />}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function Menu({ groups, open, onOpenChange, className, title, context, point, triggerEvents, ...props }: MenuProps & {
  context?: boolean; point?: Point; triggerEvents?: ComponentProps<'div'>;
}) {
  const [local, setLocal] = useState(false);
  const [last, setLast] = useState(false);
  const [parent, setParent] = useState<MenuEntry>();
  const returnTo = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const expanded = props.inline || (open ?? local);
  useLayoutEffect(() => {
    if (!expanded) {
      returnTo.current = null;
      setParent(undefined);
      setLast(false);
      return;
    }
    // Replace the list and move focus in the same commit, even on a slow frame.
    const items = root.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]');
    if (!items) return;
    if (parent) (items[1] ?? items[0])?.focus();
    else if (returnTo.current !== null) {
      (Array.from(items).find(item => item.dataset.label === returnTo.current) ?? items[0])?.focus();
      returnTo.current = null;
    }
  }, [expanded, parent]);
  function change(next: boolean) {
    setLocal(next);
    onOpenChange?.(next);
  }
  function choose(entry: MenuEntry) {
    if (entry.disabledReason) return;
    if (entry.submenu) { returnTo.current = entry.label; setParent(entry); return; }
    trigger.current?.focus();
    change(false);
    entry.onSelect?.(entry.checked === undefined ? undefined : !entry.checked);
  }
  return (
    <Popover {...props} menu context={context} point={point} triggerRef={trigger} focusLast={last} title={parent?.label ?? title} open={expanded} onOpenChange={change}
      triggerEvents={triggerEvents ?? { onKeyDown: event => {
        if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        setLast(event.key === 'ArrowUp');
        change(true);
      } }}
      className={cn('w-full p-0 sm:w-[248px] sm:p-1', className)}>
      <div ref={root}>
        <Entries groups={parent?.submenu ?? groups} choose={choose} back={parent ? () => setParent(undefined) : undefined} />
      </div>
    </Popover>
  );
}
