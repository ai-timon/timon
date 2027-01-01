'use client';

import { useEffect, useRef, useState, type ReactElement } from 'react';
import { toast } from 'sonner';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { Stepper } from '@/components/kit/settings/stepper';
import { ResetButton } from '@/components/settings/settings-parts';
import { t } from '@/lib/i18n';
import { DEFAULT_UI_ZOOM, formatUiZoom, readUiZoom, stepUiZoom, subscribeUiZoom, type UiZoomDirection, type UiZoomState } from '@/lib/ui-zoom';

/**
 * "Interface size" (desktop app): how large Timon's text and controls are in
 * every window of this computer. Rendered only where the shell answers, so
 * the web and an older desktop never see it. The keys and Ctrl+wheel change
 * the same size: the control follows them while Settings is open.
 */
export function InterfaceSizeRow(): ReactElement | null {
  const [zoom, setZoom] = useState<UiZoomState | null>(null);
  const [saving, setSaving] = useState(false);
  // Settings can close while the shell is still answering: no state is set on an unmounted control.
  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    void readUiZoom().then((state) => { if (aliveRef.current && state) setZoom(state); });
    const stop = subscribeUiZoom((factor) => { if (aliveRef.current) setZoom((old) => (old ? { ...old, factor } : old)); });
    return () => { aliveRef.current = false; stop(); };
  }, []);
  if (zoom === null) return null;

  const { factor, steps } = zoom;
  const step = async (direction: UiZoomDirection): Promise<void> => {
    setSaving(true);
    const next = await stepUiZoom(direction);
    if (!aliveRef.current) return;
    setSaving(false);
    if (next === null) { toast.error(t('appearance.zoomError')); return; }
    setZoom((old) => (old ? { ...old, factor: next } : old));
  };

  return (
    <SettingsRow
      data-interface-size-setting=""
      variant="field"
      title={t('appearance.zoomTitle')}
      description={t('appearance.zoomRow')}
      aside={factor === DEFAULT_UI_ZOOM ? undefined : (
        <ResetButton label={t('appearance.zoomReset')} disabled={saving} onClick={() => { void step('reset'); }} data-interface-size="reset" />
      )}
      control={({ disabled, ...p }) => (
        // The shell owns the notches, which are not evenly spaced: the control only says which way.
        <Stepper {...p} disabled={disabled || saving} value={factor} min={steps[0] ?? factor} max={steps.at(-1) ?? factor} step={0.01}
          formatValue={formatUiZoom} onValueChange={(next) => { void step(next > factor ? 'in' : 'out'); }} />
      )}
    />
  );
}
