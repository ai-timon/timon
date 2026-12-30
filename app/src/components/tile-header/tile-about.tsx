'use client';

/**
 * What a tile says of itself: who made it and how fresh it is, read in its
 * menu by whoever asks, never kept on screen. Only a real problem shows
 * without being asked, as one mark in the header; its words are in the
 * tooltip and in the menu.
 */

import type { MouseEventHandler, ReactElement } from 'react';
import { TriangleAlert } from 'lucide-react';
import { DropdownMenuLabel } from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

/** `title`: what the pointer gets on top of it (an exact date). */
export type TileFact = { text: string; title?: string };

export type TileAbout = {
  facts: readonly TileFact[];
  /** What keeps it from being up to date, one sentence each. */
  problems: readonly string[];
};

/** At the top of the menu. Text, not entries: there is nothing to pick. */
export function TileAboutLines({ about }: { about: TileAbout | null | undefined }): ReactElement | null {
  if (!about || about.facts.length + about.problems.length === 0) return null;
  return (
    <DropdownMenuLabel data-tile-about="" className="flex max-w-72 flex-col gap-1 pb-2 text-xs font-normal leading-snug text-muted-foreground">
      {about.problems.map((text) => (
        <span key={text} className="flex items-start gap-1.5 text-warning [overflow-wrap:anywhere]">
          <TriangleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          {text}
        </span>
      ))}
      {about.facts.map(({ text, title }) => <span key={text} title={title} className="tabular-nums [overflow-wrap:anywhere]">{text}</span>)}
    </DropdownMenuLabel>
  );
}

/** `onOpen`: opens the menu that spells it out, where a finger has no tooltip. */
export function TileProblemMark({ about, onOpen, className }: {
  about: TileAbout | null | undefined;
  onOpen?: MouseEventHandler<HTMLButtonElement>;
  className?: string;
}): ReactElement | null {
  if (!about?.problems.length) return null;
  const label = about.problems.join('\n');
  const icon = <TriangleAlert aria-hidden className="size-3.5" />;
  if (!onOpen) {
    return <span data-tile-problem="" role="img" aria-label={label} title={label} className={cn('flex shrink-0 text-warning', className)}>{icon}</span>;
  }
  return (
    <button
      type="button"
      data-tile-problem=""
      aria-label={label}
      title={label}
      // It sits on what moves the tile: a click is not a move.
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onOpen}
      className={cn('flex shrink-0 rounded p-0.5 text-warning outline-none hover:bg-warning/10 focus-visible:ring-2 focus-visible:ring-ring', className)}
    >
      {icon}
    </button>
  );
}
