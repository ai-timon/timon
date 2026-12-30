'use client';

import { useDroppable } from '@dnd-kit/core';
import { useWidgetHost } from './widget-host';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Explicit insertion gaps keep docking distinct from vertical stacking. */
export function WidgetInsertion({ id, zone, grow = true, horizontal = false, first = false }: { id: string | null; zone: string; grow?: boolean; horizontal?: boolean; first?: boolean }) {
  const { dragging, draggingTab } = useWidgetHost();
  const { setNodeRef, isOver } = useDroppable({ id: id ? `insert:${id}` : `rail:${zone}`, data: { zone } });
  // On a line, a gap is a narrow slot between two icons: no room for a caption,
  // and a full-width gap would shove the bar's other controls away.
  if (horizontal) {
    return <div ref={setNodeRef} data-widget-insertion={id ?? 'append'} title={dragging ? (id ? t('widgets.insert') : t('widgets.append')) : undefined}
      className={cn('shrink-0 self-stretch rounded-md transition-colors', dragging ? 'my-0.5 w-5 border border-dashed border-border' : 'w-0', isOver && 'border-primary bg-primary/10')} />;
  }
  // Opening large targets above the cards would move every tab strip as
  // soon as the drag starts. Use the existing gaps while dragging a tab.
  if (draggingTab) {
    const fill = id === null && grow;
    return <div data-widget-insertion={id ?? 'append'} className={cn('relative h-0 shrink-0', fill && 'flex-1')}>
      <div
        ref={setNodeRef}
        title={id ? t('widgets.insert') : t('widgets.append')}
        className={cn('absolute inset-x-0 z-[2] min-h-3 rounded-sm', first ? 'bottom-full' : 'top-0', fill && 'bottom-0', isOver && 'bg-primary/25')}
      />
    </div>;
  }
  return <div ref={setNodeRef} data-widget-insertion={id ?? 'append'} className={cn('shrink-0 rounded-md transition-colors', id === null && grow && 'flex-1', dragging ? 'min-h-8 border border-dashed border-border' : 'h-0', isOver && 'border-primary bg-primary/10')}>
    {dragging && <p className="pointer-events-none py-2 text-center text-[11px] text-muted-foreground">{id ? t('widgets.insert') : t('widgets.append')}</p>}
  </div>;
}
