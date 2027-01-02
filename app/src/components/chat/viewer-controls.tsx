'use client';

/** The buttons under an enlarged image. */

import type { ReactElement } from 'react';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';

import { IconButton, type IconButtonProps } from '@/components/kit/actions';
import { cn } from '@/components/kit/cn';
import { Tooltip } from '@/components/kit/overlays';
import { t } from '@/lib/i18n';
import { formatPercent } from '@/lib/intl';
import type { useImageZoom } from './use-image-zoom';

export const PHONE_CONTROL = 'max-sm:size-kit-touch-target';

/** `off` rather than `disabled`: a button that disables itself would drop the focus, and the viewer's keys with it. */
export function Control({ name, shortcut, off, ...props }: Omit<IconButtonProps, 'aria-label' | 'name'> & { name: string; shortcut: string; off: boolean }): ReactElement {
  return (
    <IconButton
      {...props}
      aria-label={name}
      aria-disabled={off || undefined}
      tooltip={(trigger, label) => <Tooltip label={label} shortcut={shortcut}>{trigger}</Tooltip>}
    />
  );
}

export function ZoomControls({ zoom, ready, className }: {
  zoom: ReturnType<typeof useImageZoom>;
  /** The image is there to be zoomed. */
  ready: boolean;
  className?: string;
}): ReactElement {
  return (
    <div className={cn('flex items-center', className)}>
      <Control name={t('chatMedia.zoomOut')} shortcut="-" off={!zoom.zoomed} onClick={zoom.zoomOut} icon={<ZoomOut />} className={PHONE_CONTROL} />
      <output className="min-w-12 text-center max-[379px]:hidden">{formatPercent(zoom.zoom)}</output>
      <Control name={t('chatMedia.zoomIn')} shortcut="+" off={!ready || zoom.atMax} onClick={zoom.zoomIn} icon={<ZoomIn />} className={PHONE_CONTROL} />
      <Control name={t('chatMedia.zoomFit')} shortcut="0" off={!zoom.zoomed} onClick={zoom.fit} icon={<Maximize />} className={PHONE_CONTROL} />
    </div>
  );
}
