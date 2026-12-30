'use client';

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactElement } from 'react';
import { X } from 'lucide-react';
import { t } from '@/lib/i18n';
import { aimedSlotPlace, reportSlotPlace, subscribeSlotPlaces } from '@/lib/island-slot-places';
import type { Rect } from '@/lib/island-tree';
import { cn } from '@/lib/utils';
import { revealClasses, revealZone, useIslandRevealed, type IslandReveal } from './island-reveal';

const nowhere = () => null;

/**
 * An empty place of the grid (`island-slot.ts`): barely a tint, so that the
 * hole reads as one without asking to be filled. Its one control gives the
 * room back to the neighbours.
 */
export function IslandSlotPlace({ id, rect, reveal, inviting, onClose }: {
  id: string;
  rect: Rect;
  reveal: IslandReveal | null;
  /** Something is being dragged: the places it could take are easier to see. */
  inviting: boolean;
  /** Absent while the arrangement cannot be written. */
  onClose?: () => void;
}): ReactElement {
  const node = useRef<HTMLDivElement>(null);
  const shown = useIslandRevealed(reveal, id);
  const aimed = useSyncExternalStore(subscribeSlotPlaces, aimedSlotPlace, nowhere) === id;
  // At every render: the grid renders its tiles whenever it moves one.
  useLayoutEffect(() => { if (node.current) reportSlotPlace(id, node.current.getBoundingClientRect()); });
  useEffect(() => {
    const again = () => { if (node.current) reportSlotPlace(id, node.current.getBoundingClientRect()); };
    window.addEventListener('resize', again);
    return () => { window.removeEventListener('resize', again); reportSlotPlace(id, null); };
  }, [id]);
  return (
    <div
      ref={node}
      role="group"
      aria-label={t('islands.slot.label')}
      data-island={id}
      data-island-slot=""
      {...revealZone(id)}
      data-aimed={aimed || undefined}
      className={cn(
        'absolute rounded-[var(--timon-island-radius)] transition-colors',
        aimed ? 'bg-primary/20' : inviting || (reveal && shown) ? 'bg-foreground/[0.05]' : 'bg-foreground/[0.018]',
      )}
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      {onClose && (
        <div className={cn('absolute right-1.5 top-1', revealClasses(reveal !== null, shown))}>
          <button
            type="button"
            data-island-slot-close=""
            aria-label={t('islands.slot.close')}
            title={t('islands.slot.close')}
            onClick={onClose}
            className="block rounded-md p-1 text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
