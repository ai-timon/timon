'use client';

import { useContext, useId, type ComponentProps, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { ChevronRight, CircleAlert } from 'lucide-react';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FOCUS_INSET } from '../states';
import { GroupedRows } from './settings-row-group';

interface ControlProps {
  'aria-labelledby': string;
  'aria-describedby': string;
  disabled: boolean;
}

export interface SettingsRowProps extends Omit<ComponentProps<'div'>, 'children' | 'title'> {
  title: string;
  /** When disabled, explain why here. */
  description?: ReactNode;
  /** Shown over the text on hover: a name for the curious, never what a user needs. */
  hint?: string;
  /**
   * `field`: a number or another narrow control, which stays beside its text.
   * `action`: a button. `value`: something to read. `link`: opens a page.
   */
  variant: 'switch' | 'select' | 'segmented' | 'stacked' | 'field' | 'action' | 'value' | 'link';
  disabled?: boolean;
  /** Only a `link` row goes without one. */
  control?: (props: ControlProps) => ReactElement;
  /** An avatar before the text. */
  head?: ReactNode;
  /** Quiet icon actions, before the control so that every control ends on the same edge. */
  aside?: ReactNode;
  /** Why the value was refused, under the text. */
  error?: ReactNode;
  /** What the row unfolds under itself, such as a confirmation. */
  below?: ReactNode;
  /** Where a `link` row leads. */
  onOpen?: () => void;
  /** The row a search led to. */
  highlighted?: boolean;
}

const HOVER = 'kit-hover:bg-[color:color-mix(in_srgb,var(--kit-foreground)_var(--kit-state-hover),transparent)] motion-safe:transition-colors motion-safe:duration-kit-fast';
const STAYS = new Set<SettingsRowProps['variant']>(['switch', 'field', 'action', 'value', 'link']);
const OWN_CLICK = 'button, a, input, select, textarea, label, [role=switch], [role=combobox]';

export function SettingsRow({ title, description, hint, variant, disabled = false, control, head, aside, error, below, onOpen, highlighted, className, ...props }: SettingsRowProps): ReactElement {
  const titleId = useId();
  const descriptionId = useId();
  const grouped = useContext(GroupedRows);
  const toggle = variant === 'switch';
  const link = variant === 'link';
  // A label hands a click on its text to the first button inside it: beside other actions, the row forwards it itself.
  const Row = toggle && !aside ? 'label' : 'div';
  const described = description != null && description !== '';
  const forward = toggle && aside && !disabled ? (event: MouseEvent<HTMLElement>) => {
    const target = event.target as Element;
    // A menu opened from the row is portalled out of it, yet its clicks still come through here.
    if (!event.currentTarget.contains(target) || target.closest(OWN_CLICK)) return;
    event.currentTarget.querySelector<HTMLElement>('[role=switch], input[type=checkbox]')?.click();
  } : undefined;
  const controlProps: ControlProps = { 'aria-labelledby': titleId, 'aria-describedby': descriptionId, disabled };

  return (
    <div {...props} data-row-live={(toggle || link) && !disabled ? '' : undefined} data-row-head={head ? '' : undefined}
      className={cn('[container-type:inline-size]', highlighted && 'rounded-kit-item bg-kit-primary/20', className)}>
      <Row aria-disabled={disabled || undefined} onClick={forward} className={cn(
        'flex items-center justify-between gap-4 rounded-kit-item px-4',
        variant === 'value' ? 'min-h-kit-row-height py-2' : !grouped ? 'min-h-kit-settings-row-height py-3' : described ? 'min-h-14 py-2.5' : 'min-h-12 py-2.5',
        variant === 'stacked' ? cn('flex-col', grouped ? 'items-stretch gap-2' : 'items-start')
          : !STAYS.has(variant) && '[@container(max-width:359px)]:flex-col [@container(max-width:359px)]:items-start',
        toggle && 'cursor-pointer', (toggle || link) && HOVER, link && 'relative',
        KIT_DISABLED,
      )}>
        {link && <button type="button" {...controlProps} onClick={onOpen} className={cn('absolute inset-0 rounded-kit-item', KIT_FOCUS_INSET)} />}
        {head && <span className={cn('flex shrink-0', link && 'pointer-events-none')}>{head}</span>}
        <span title={hint} className={cn('min-w-0 [overflow-wrap:anywhere]', (head || link || grouped) && variant !== 'stacked' && 'flex-1', link && 'pointer-events-none')}>
          <span id={titleId} className={cn('block text-kit-ui text-kit-foreground', variant === 'value' ? 'font-medium' : 'font-semibold')}>{title}</span>
          {/* Always there: the control points at it. */}
          <span id={descriptionId} className={described || error ? cn('block text-kit-small text-kit-muted-foreground', !grouped && 'mt-0.5') : 'hidden'}>
            {description}
            {error ? <span role="alert" className="flex items-start gap-1.5 font-medium text-kit-destructive">
              <CircleAlert aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-kit-icon-size-sm shrink-0" />{error}
            </span> : null}
          </span>
        </span>
        <span className={cn('flex max-w-full shrink-0 items-center kit-coarse:min-h-kit-touch-target', (aside || link) && 'gap-1',
          grouped && variant === 'stacked' && 'w-full [&>*]:min-w-0 [&>*]:flex-1')}>
          {aside}
          {link && control ? <span className="relative me-2 flex items-center">{control(controlProps)}</span> : control?.(controlProps)}
          {link && <ChevronRight aria-hidden="true" strokeWidth={1.75} className="pointer-events-none size-kit-icon-size shrink-0 text-kit-muted-foreground rtl:rotate-180" />}
        </span>
      </Row>
      {below && <div className="px-2 pb-2">{below}</div>}
    </div>
  );
}
