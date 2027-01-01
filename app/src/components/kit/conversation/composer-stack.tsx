import { Children, isValidElement, type ReactNode } from 'react';
import { cn } from '../cn';

/**
 * One floor of the stack. A floor paints the band and its content gives up its
 * own surface; the rows inside become veils, which read on any band. Each floor
 * after the first runs over the foot of the one above, past its rounded corners,
 * and an empty floor (a queue with nothing in it) takes no room.
 */
const FLOOR = [
  'relative min-h-[3.25rem] shrink-0 rounded-t-kit-card pb-4 empty:hidden [div:not(:empty)~&]:-mt-4',
  '[&>*]:!bg-transparent [&>*]:!shadow-none',
  '[--kit-surface-2:color-mix(in_srgb,var(--kit-foreground)_7%,transparent)]',
  '[--kit-surface-4:color-mix(in_srgb,var(--kit-foreground)_11%,transparent)]',
  // The bands fade from the composer up; `of` skips the floors that hold nothing.
  'bg-[color:color-mix(in_srgb,var(--kit-tray-2)_48%,var(--kit-surface-0))]',
  '[&:nth-last-child(1_of_:not(:empty))]:bg-[color:var(--kit-tray-1)]',
  '[&:nth-last-child(2_of_:not(:empty))]:bg-[color:var(--kit-tray-2)]',
  '[&:nth-last-child(3_of_:not(:empty))]:bg-[color:color-mix(in_srgb,var(--kit-tray-2)_70%,var(--kit-surface-0))]',
].join(' ');

/** What waits for an answer says so on its header line, a wash that melts into the band. */
const WAITING = 'bg-[image:linear-gradient(color-mix(in_srgb,var(--kit-warning)_var(--kit-tray-wash),transparent),transparent)] bg-[length:100%_34px] bg-no-repeat';

/**
 * What stays piled on the composer: the cards waiting for an answer on top, the
 * queued turns under them. Bounded as a whole, so a tall card scrolls inside
 * the stack and never pushes the field off the screen.
 */
export function ComposerStack({ waiting, queue, perched }: {
  waiting?: ReactNode;
  queue?: ReactNode;
  /** A mascot sits on the composer: the lowest floor leaves it room. */
  perched?: boolean;
}) {
  const floors = [
    ...Children.toArray(waiting).map((card, i) => ({ card, urgent: true, key: isValidElement(card) && card.key != null ? card.key : i })),
    ...(queue ? [{ card: queue, urgent: false, key: 'queue' }] : []),
  ];
  if (!floors.length) return null;
  return (
    <div data-composer-stack="" className={cn(
      'relative flex max-h-[min(30rem,55dvh)] min-h-0 flex-col overflow-y-auto overscroll-contain [&:has(>:not(:empty))]:-mb-4',
      perched && '[&>:nth-last-child(1_of_:not(:empty))]:pb-8',
    )}>
      {floors.map(({ card, urgent, key }) => (
        <div key={key} data-composer-floor={urgent ? 'waiting' : 'queue'} className={cn(FLOOR, urgent && WAITING)}>{card}</div>
      ))}
    </div>
  );
}
