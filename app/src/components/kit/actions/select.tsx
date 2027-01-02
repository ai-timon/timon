'use client';

import { useCallback, useEffect, useId, useRef, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { t } from '@/lib/i18n';
import { NativeViewCover } from '@/lib/native-view-cover';
import { cn } from '../cn';
import { description, fieldClass, InputField, type FieldCopy } from './input-field';
import { Input } from './input';
import { SelectList } from './select-list';

export interface SelectOption {
  value: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  /** Shown over the option on hover: why it cannot be chosen. */
  hint?: string;
}

export interface SelectProps extends Omit<FieldCopy, 'label'>, Omit<ComponentProps<'button'>, 'children' | 'type' | 'value' | 'onChange'> {
  /** Omit when a SettingsRow names the field through `aria-labelledby`. */
  label?: ReactNode;
  /** `sm`: as wide as its value, at the end of a SettingsRow. */
  size?: 'md' | 'sm';
  value: string;
  options: readonly SelectOption[];
  onValueChange: (value: string) => void;
  /** Shown faintly while no option matches the value. */
  placeholder?: string;
  /** Render the overlay family's Sheet on a phone. */
  sheet?: (content: ReactElement, close: () => void) => ReactElement;
}

const SEARCH_THRESHOLD = 10;
/** An icon, or a colour dot: `<span className="size-2 rounded-full" />`. */
const iconClass = 'flex shrink-0 [&_svg]:size-kit-icon-size [&_svg]:stroke-[1.75]';

export function Select({ label, size = 'md', options, value, onValueChange, placeholder, help, error, id, className, sheet,
  onKeyDown, onClick, onBlur, name, ...props }: SelectProps): ReactElement {
  const generated = useId();
  const field = id ?? generated;
  const list = field + '-list';
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState('');
  const [phone, setPhone] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);
  const current = options.find((option) => option.value === value);
  const visible = query ? options.filter((option) => option.label.toLocaleLowerCase().includes(query.toLocaleLowerCase())) : options;
  const disabled = props.disabled || props['aria-disabled'] === true || props['aria-disabled'] === 'true';
  const expanded = open && !disabled;
  const searchable = phone && options.length > SEARCH_THRESHOLD;
  const activeId = expanded && visible[active] ? list + '-' + active : undefined;
  const labelledBy = props['aria-labelledby'] ?? (label != null ? field + '-label' : undefined);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
  }, []);
  useEffect(() => { if (disabled) close(); }, [disabled, close]);

  function show() {
    if (disabled) return;
    setPhone(window.matchMedia?.('(max-width: 639px)').matches ?? false);
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
    setOpen(true);
  }
  function choose(option?: SelectOption) {
    if (!option || option.disabled) return;
    close();
    anchor.current?.querySelector('button')?.focus();
    if (option.value !== value) onValueChange(option.value);
  }

  const content = expanded && (
    <SelectList phone={phone} inSheet={phone && !!sheet} anchor={anchor} activeId={activeId} onDismiss={close}>
      <div role="listbox" id={list} aria-label={props['aria-label']} aria-labelledby={labelledBy} className="flex min-h-0 flex-col gap-0.5 overflow-y-auto p-1">
        {visible.map((option, index) => (
          <div key={option.value} id={list + '-' + index} role="option" aria-selected={value === option.value}
            aria-disabled={option.disabled} title={option.hint} onPointerMove={(event) => { if (event.pointerType !== 'touch') setActive(index); }}
            onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)}
            className={cn(
              'flex h-kit-control-height shrink-0 items-center gap-2 rounded-kit-item px-3 text-kit-ui kit-coarse:min-h-kit-touch-target max-sm:min-h-kit-touch-target',
              option.disabled ? 'cursor-not-allowed opacity-kit-disabled' : 'cursor-pointer',
              active === index ? 'bg-kit-surface-4 text-kit-foreground' : value === option.value ? 'text-kit-foreground' : 'text-kit-foreground-2',
            )}>
            {option.icon && <span aria-hidden="true" className={iconClass}>{option.icon}</span>}
            <span className="truncate">{option.label}</span>
            {value === option.value && <Check aria-hidden="true" strokeWidth={1.75} className="ms-auto size-kit-icon-size shrink-0" />}
          </div>
        ))}
      </div>
      {!visible.length && <span role="status" className="p-3 text-kit-small text-kit-muted-foreground">{t('kitActions.empty')}</span>}
      {searchable && <Input label={t('kitActions.search')} autoFocus value={query} role="combobox"
        aria-expanded aria-controls={list} aria-activedescendant={activeId}
        onChange={(event) => { setQuery(event.target.value); setActive(0); }} />}
    </SelectList>
  );

  return (
    <InputField label={label} id={field} help={help} error={error}>
      <div ref={anchor} onKeyDown={(event) => {
        if (event.defaultPrevented || event.nativeEvent.isComposing || disabled) return;
        const key = event.key;
        if (!expanded) {
          if (!['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(key)) return;
          show();
        } else if (key === 'Escape') {
          close();
          anchor.current?.querySelector('button')?.focus();
          event.stopPropagation();
        } else if (key === 'Tab') {
          close();
          return;
        } else if (key === 'ArrowDown' || key === 'ArrowUp') {
          if (visible.length) setActive((active + (key === 'ArrowDown' ? 1 : -1) + visible.length) % visible.length);
        } else if (key === 'Enter') choose(visible[active]);
        else if (event.target instanceof HTMLInputElement) return;
        else if (key === ' ') choose(visible[active]);
        else if (key === 'Home') setActive(0);
        else if (key === 'End') setActive(Math.max(0, visible.length - 1));
        else if (key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
          const index = visible.findIndex((option) => option.label.toLocaleLowerCase().startsWith(key.toLocaleLowerCase()));
          if (index >= 0) setActive(index);
        } else return;
        event.preventDefault();
      }}>
        <button {...props} type="button" id={field} role="combobox" aria-haspopup="listbox"
          aria-expanded={expanded} aria-controls={expanded ? list : undefined} aria-activedescendant={activeId}
          aria-labelledby={labelledBy}
          aria-invalid={error ? true : props['aria-invalid']}
          aria-describedby={description(field, { help, error }, props['aria-describedby'])}
          onKeyDown={onKeyDown}
          onBlur={(event) => { onBlur?.(event); if (!phone) close(); }}
          onClick={(event) => { onClick?.(event); if (!event.defaultPrevented) expanded ? close() : show(); }}
          className={cn(fieldClass(error), 'flex items-center gap-2 text-start', size === 'sm' && 'h-kit-button-height-sm w-auto max-w-full pe-2.5 ps-3', className)}>
          {current?.icon && <span aria-hidden="true" className={iconClass}>{current.icon}</span>}
          {current ? <span className="truncate">{current.label}</span> : <span className="truncate text-kit-faint-foreground">{placeholder}</span>}
          <ChevronDown aria-hidden="true" strokeWidth={1.75} className={cn('ms-auto size-kit-icon-size-sm shrink-0 text-kit-muted-foreground motion-safe:transition-transform motion-safe:duration-kit-fast', expanded && 'rotate-180')} />
        </button>
        {name && <input type="hidden" name={name} form={props.form} value={value} disabled={disabled} />}
        {content && createPortal(<>
          <NativeViewCover />
          {phone && sheet ? sheet(content, close) : content}
        </>, document.body)}
      </div>
    </InputField>
  );
}
