'use client';

/**
 * The enlarged view of an image of the user, whether already sent or still
 * waiting in the composer, so both open and zoom the same way. The zoom
 * itself is `useImageZoom`, shared with the images an agent shows.
 */

import React, { useState } from 'react';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';

import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useImageZoom } from './use-image-zoom';

export function UserImageDialog({ src, name, onClose }: {
  src: string | null;
  /** File name, shown so the user can check what they are about to send. */
  name?: string;
  onClose: () => void;
}) {
  return (
    <Dialog open={src !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      {/* Keyed: another image starts at its fitted size. */}
      {src !== null && <ZoomableImage key={src} src={src} name={name} />}
    </Dialog>
  );
}

function ZoomableImage({ src, name }: { src: string; name?: string }) {
  const zoom = useImageZoom();
  // Read on the first render, before the dialog takes the focus: there is no
  // `DialogTrigger` to give it back to.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  const label = name || t('chatMedia.image');

  return (
    <DialogContent
      className="chat-media-lightbox max-w-[min(96vw,1400px)] grid-cols-[minmax(0,1fr)] gap-2 p-3 focus-visible:outline-none"
      onKeyDown={zoom.onKeyDown}
      // The title says it all: no description to point at.
      aria-describedby={undefined}
      // The first button is inactive at the fitted size: focus the dialog,
      // where the zoom keys work and Tab reaches the buttons.
      onOpenAutoFocus={(event) => {
        event.preventDefault();
        (event.currentTarget as HTMLElement).focus();
      }}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (opener?.isConnected) opener.focus();
      }}
    >
      {/* Room on the right for the dialog's own close button. */}
      <div className="flex min-w-0 items-center gap-1 pr-8">
        <DialogTitle
          className={cn('min-w-0 flex-1 truncate text-sm font-medium leading-normal', !name && 'sr-only')}
          title={name}
        >
          {label}
        </DialogTitle>
        <div className="ml-auto flex shrink-0 gap-1">
          <ZoomButton label={t('chatMedia.zoomOut')} disabled={!zoom.zoomed} onClick={zoom.zoomOut}>
            <ZoomOut className="size-4" />
          </ZoomButton>
          <ZoomButton label={t('chatMedia.zoomFit')} disabled={!zoom.zoomed} onClick={zoom.fit}>
            <Maximize className="size-4" />
          </ZoomButton>
          <ZoomButton label={t('chatMedia.zoomIn')} disabled={zoom.atMax} onClick={zoom.zoomIn}>
            <ZoomIn className="size-4" />
          </ZoomButton>
        </div>
      </div>
      <div
        ref={zoom.viewRef}
        tabIndex={zoom.zoomed ? 0 : -1}
        className={cn(
          'flex max-h-[80vh] min-w-0 overflow-auto rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          zoom.zoomed && 'cursor-grab active:cursor-grabbing',
        )}
        {...zoom.pointer}
        onDoubleClick={zoom.onDoubleClick}
      >
        {/* Not draggable: a native image drag would drop it back into the composer. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={zoom.imageRef}
          src={src}
          alt={label}
          draggable={false}
          className="m-auto block shrink-0 object-contain"
          style={zoom.imageStyle ?? { maxWidth: '100%', maxHeight: '80vh' }}
        />
      </div>
    </DialogContent>
  );
}

function ZoomButton({ label, disabled, onClick, children }: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  // `aria-disabled` rather than `disabled`: a button that disables itself
  // would drop the focus, and the zoom keys with it.
  return (
    <button
      type="button"
      onClick={onClick}
      aria-disabled={disabled}
      aria-label={label}
      title={label}
      className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-disabled:pointer-events-none aria-disabled:opacity-40"
    >
      {children}
    </button>
  );
}
