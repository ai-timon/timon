'use client';

import { useEffect, useEffectEvent, useMemo, useState, type ComponentProps, type ReactElement } from 'react';
import { DayButton, DayPicker, type DayButtonProps } from 'react-day-picker';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { calendarLocale } from '@/lib/calendar-locale';
import { joinLocalValue, splitLocalValue } from '@/lib/date-time-value';
import { getLocale, t } from '@/lib/i18n';
import { formatDate } from '@/lib/intl';
import { IconButton } from '../actions';
import { cn } from '../cn';
import { KIT_DISABLED, KIT_FILL, KIT_FOCUS_INSET } from '../states';

/** Days are `YYYY-MM-DD` in local time, both ends included: one day is a period that ends where it starts. */
export interface CalendarPeriod {
  from: string;
  to: string;
}

export interface CalendarProps extends Omit<ComponentProps<'div'>, 'children' | 'defaultValue' | 'role'> {
  'aria-label': string;
  value: CalendarPeriod | null;
  /** One click picks a day, a second one makes a period of the two, a third starts again. */
  onValueChange: (value: CalendarPeriod) => void;
  /** The days that carry a dot. */
  activeDays?: Iterable<string>;
  /** What the dot says to a screen reader, "has missions". */
  activeLabel?: string;
  /** The last day that can be picked; the months after it are out of reach. */
  max?: string;
  /** Tells the month on screen (`YYYY-MM`), the first one included: load its active days then. */
  onMonthChange?: (month: string) => void;
}

const toDate = (day: string): Date | undefined => splitLocalValue(`${day}T00:00`)?.date;
const toDay = (date: Date): string => joinLocalValue(date, '00:00').slice(0, 10);
const toMonth = (day: string): string => day.slice(0, 7);

function Day({ className, children, ...props }: DayButtonProps): ReactElement {
  const { range_start: first, range_end: last, range_middle: inside, active, today } = props.modifiers;
  const end = first || last;
  return (
    <DayButton {...props} className={cn(
      'relative h-9 w-full text-kit-ui tabular-nums kit-coarse:h-kit-touch-target',
      end ? 'font-semibold text-kit-primary-foreground [--kit-fill:var(--kit-primary)]'
        : inside ? 'text-kit-foreground [--kit-fill:var(--kit-control)]' : 'rounded-kit-item [--kit-fill:transparent]',
      !end && (today ? 'font-semibold text-kit-primary-text' : !inside && (active ? 'text-kit-foreground' : 'text-kit-muted-foreground')),
      first && 'rounded-s-kit-item', last && 'rounded-e-kit-item',
      KIT_FILL, KIT_FOCUS_INSET, KIT_DISABLED, className,
    )}>
      {children}
      {active && <span aria-hidden="true" data-dot="" className="absolute inset-x-0 bottom-1 mx-auto size-1 rounded-full bg-current" />}
    </DayButton>
  );
}

function PreviousMonth({ children: _, className: __, ...props }: ComponentProps<'button'>): ReactElement {
  return <IconButton {...props} size="sm" aria-label={t('kitTracking.previousMonth')} icon={<ChevronLeft className="rtl:rotate-180" />} />;
}

function NextMonth({ children: _, className: __, ...props }: ComponentProps<'button'>): ReactElement {
  return <IconButton {...props} size="sm" aria-label={t('kitTracking.nextMonth')} icon={<ChevronRight className="rtl:rotate-180" />} />;
}

// Outside the render, or every one of them would remount the days and lose the focus.
const COMPONENTS = { DayButton: Day, PreviousMonthButton: PreviousMonth, NextMonthButton: NextMonth };
const CLASSES = {
  month: 'grid grid-cols-[auto_1fr_auto] items-center gap-y-2',
  month_caption: 'text-center',
  caption_label: 'inline-block text-kit-ui font-semibold text-kit-foreground first-letter:uppercase',
  month_grid: 'col-span-3 w-full table-fixed border-collapse',
  weekday: 'pb-1 text-center text-kit-micro uppercase text-kit-muted-foreground',
  day: 'p-0 pb-0.5',
};

const caption = (date: Date): string => formatDate(date, { month: 'long', year: 'numeric' });

/** A month to pick a day or a period in, with a dot under the days where something happened. */
export function Calendar({ value, onValueChange, activeDays, activeLabel, max, onMonthChange, className, ...props }: CalendarProps): ReactElement {
  const [month, setMonth] = useState(() => toMonth(value?.to ?? max ?? toDay(new Date())));
  // A period set from outside ("Last month") comes into view; one picked here is already there.
  const period = value ? `${value.from}/${value.to}` : '';
  const [seen, setSeen] = useState(period);
  if (period !== seen) {
    setSeen(period);
    if (value && (month < toMonth(value.from) || month > toMonth(value.to))) setMonth(toMonth(value.to));
  }
  const tellMonth = useEffectEvent((shown: string) => onMonthChange?.(shown));
  useEffect(() => { tellMonth(month); }, [month]);

  const active = useMemo(() => new Set(activeDays), [activeDays]);
  const last = max === undefined ? undefined : toDate(max);
  const pick = (date: Date): void => {
    const day = toDay(date);
    if (!value || value.from !== value.to) onValueChange({ from: day, to: day });
    else onValueChange(day < value.from ? { from: day, to: value.to } : { from: value.from, to: day });
  };
  return (
    <div {...props} role="group" className={cn('w-full', className)}>
      <DayPicker mode="range" navLayout="around" locale={calendarLocale(getLocale())}
        month={toDate(`${month}-01`)} onMonthChange={(date) => setMonth(toMonth(toDay(date)))} endMonth={last}
        selected={value ? { from: toDate(value.from), to: toDate(value.to) } : undefined}
        onSelect={(_range, date) => pick(date)}
        disabled={last && { after: last }} modifiers={{ active: (date) => active.has(toDay(date)) }}
        formatters={{ formatCaption: caption, formatWeekdayName: (date) => formatDate(date, { weekday: 'narrow' }) }}
        labels={{
          labelGrid: caption,
          labelWeekday: (date) => formatDate(date, { weekday: 'long' }),
          labelDayButton: (date, modifiers) => [
            formatDate(date, 'full'),
            modifiers.today && t('kitTracking.today'),
            modifiers.active && (activeLabel ?? t('kitTracking.active')),
            modifiers.selected && t('kitTracking.selected'),
          ].filter(Boolean).join(', '),
        }}
        components={COMPONENTS} classNames={CLASSES} />
    </div>
  );
}
