'use client';

/**
 * The workspace background, in Settings › Interface › Appearance: a row that
 * says what it is, and the page that changes it. The page behind the window
 * follows every change, so nothing waits for a save.
 */
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/kit/actions/button';
import { PillTabs } from '@/components/kit/actions/pill-tabs';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { ChoiceGrid } from '@/components/kit/settings/choice-grid';
import { ColorPicker } from '@/components/kit/settings/color-picker';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { Breadcrumb } from '@/components/provider-page/provider-page';
import { ResetButton, RowMenu, SliderRow } from '@/components/settings/settings-parts';
import { useColorScheme } from '@/components/theme-provider';
import { t } from '@/lib/i18n';
import { formatPercent } from '@/lib/intl';
import { BACKGROUND_PATTERNS, type BackgroundConfig, type BackgroundPattern as Pattern } from './background-model';
import { BackgroundPattern } from './background-pattern';
import { BackgroundSurface, useBackground } from './background-provider';
import { BackgroundPhotoError, prepareBackgroundPhoto, uploadBackgroundPhoto } from './background-photo';

function backgroundStatus(background: BackgroundConfig): string {
  if (background.mode === 'photo') return `${t('appearance.background.photo')} · ${t('appearance.background.photoStatus', { veil: Math.round(background.veil * 100) })}`;
  if (background.pattern === 'none') return t('settingsPages.appearance.noPattern');
  return t('appearance.background.patternStatus', { pattern: t(`appearance.background.patterns.${background.pattern}`), intensity: Math.round(background.intensity * 100) });
}

/** What the background is now, and the way to its page. */
export function BackgroundRow({ onOpen }: { onOpen: () => void }): ReactElement {
  const { background } = useBackground();
  return <SettingsRow variant="link" data-background-row="" title={t('appearance.background.title')} description={backgroundStatus(background)} onOpen={onOpen} />;
}

export function BackgroundPage({ onBack }: { onBack: () => void }): ReactElement {
  const { background, ready, update } = useBackground();
  const { scheme } = useColorScheme();
  const [themeColor, setThemeColor] = useState('#181b20');
  useEffect(() => {
    const sync = () => {
      const rgb = getComputedStyle(document.body).backgroundColor.match(/\d+/g);
      if (rgb && rgb.length >= 3) setThemeColor('#' + rgb.slice(0, 3).map(v => Number(v).toString(16).padStart(2, '0')).join(''));
    };
    sync();
    window.addEventListener('timon:theme-painted', sync);
    return () => window.removeEventListener('timon:theme-painted', sync);
  }, [scheme]);
  const [uploading, setUploading] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = !ready || uploading;
  const upload = async (file: File) => {
    setUploading(true);
    try {
      const dataUrl = await prepareBackgroundPhoto(file);
      if (!alive.current) return;
      const url = await uploadBackgroundPhoto(dataUrl);
      if (!alive.current) {
        void fetch(url, { method: 'DELETE' }).catch(() => {});
        return;
      }
      const old = background.photo;
      const ok = await update({ photo: url, mode: 'photo' });
      if (ok && old && old !== url) void fetch(old, { method: 'DELETE' }).catch(() => {});
    } catch (error) {
      const code = error instanceof BackgroundPhotoError ? error.code : 'decode';
      if (alive.current) toast.error(t(`appearance.background.errors.${code}`));
    } finally { if (alive.current) setUploading(false); }
  };
  const removePhoto = async () => {
    const old = background.photo;
    if (!old) return;
    const ok = await update({ photo: null, mode: 'pattern' });
    if (ok) void fetch(old, { method: 'DELETE' }).catch(() => {});
  };
  const customColor = background.colors[scheme];
  const pickMode = (mode: string) => {
    if (mode === 'photo' && !background.photo) fileInput.current?.click();
    else void update({ mode: mode === 'photo' ? 'photo' : 'pattern' });
  };
  return <>
    <Breadcrumb root={t('settingsDialog.category.interface')} name={t('appearance.background.title')} onBack={onBack} />
    <div data-background-settings="" aria-busy={busy || undefined} className="flex flex-col gap-5">
      <div role="img" aria-label={t('appearance.background.preview')} className="relative h-40 overflow-hidden rounded-kit-card">
        <BackgroundSurface background={background} />
      </div>
      <SettingsSection aria-label={t('appearance.background.title')}>
        <SettingsRow variant="segmented" title={t('settingsPages.appearance.backgroundType')} disabled={busy}
          control={({ disabled, ...p }) => (
            <PillTabs {...p} aria-label={t('settingsPages.appearance.backgroundType')} aria-disabled={disabled || undefined} size="xs" data-choice="background-mode"
              options={(['pattern', 'photo'] as const).map((mode) => ({ value: mode, label: t(`appearance.background.${mode}`) }))}
              value={background.mode} onValueChange={pickMode} />
          )} />
        <SettingsRow variant="field" title={t('appearance.background.color')} description={customColor ?? t('appearance.background.themeColor')} disabled={busy}
          aside={customColor ? (
            <ResetButton label={t('appearance.background.useThemeColor')} disabled={busy} data-background-color-reset=""
              onClick={() => void update({ colors: { ...background.colors, [scheme]: null } })} />
          ) : undefined}
          control={(p) => (
            <ColorPicker {...p} data-background-color="" value={customColor ?? themeColor}
              onValueChange={(hex) => void update({ colors: { ...background.colors, [scheme]: hex } })} />
          )} />
      </SettingsSection>
      {background.mode === 'pattern' && (
        <SettingsSection title={t('appearance.background.pattern')}>
          <ChoiceGrid label={t('appearance.background.pattern')} data-background-pattern-choice="" value={background.pattern}
            options={BACKGROUND_PATTERNS.map((pattern) => ({
              value: pattern,
              label: t(`appearance.background.patterns.${pattern}`),
              disabled: busy,
              preview: (
                <span className="relative block h-12 w-20 overflow-hidden rounded-kit-inline" style={{ backgroundColor: background.colors[scheme] ?? 'hsl(var(--background))' }}>
                  <BackgroundPattern pattern={pattern} intensity={0.65} />
                </span>
              ),
            }))}
            onValueChange={(pattern) => void update({ pattern: pattern as Pattern })} />
          {background.pattern !== 'none' && (
            <SliderRow label={t('appearance.background.intensity')} min={0} max={65} disabled={busy} value={Math.round(background.intensity * 100)}
              formatValue={(value) => formatPercent(value / 100)} onValueChange={(value) => void update({ intensity: value / 100 })} />
          )}
        </SettingsSection>
      )}
      {(background.mode === 'photo' || uploading) && (
        <SettingsSection title={t('appearance.background.photo')}>
          <SettingsRow variant="action" title={t('appearance.background.photo')} description={t('appearance.background.photoHint')}
            aside={background.photo ? (
              <RowMenu label={t('settingsPages.more')} disabled={busy}
                groups={[{ items: [{ label: t('appearance.background.remove'), icon: <Trash2 />, danger: true, onSelect: () => void removePhoto() }] }]} />
            ) : undefined}
            control={(p) => (
              <Button {...p} size="sm" icon={<ImagePlus />} disabled={busy} onClick={() => fileInput.current?.click()}>
                {t(uploading ? 'appearance.background.uploading' : 'appearance.background.replace')}
              </Button>
            )} />
          <SliderRow label={t('appearance.background.veil')} min={10} max={95} disabled={busy} value={Math.round(background.veil * 100)}
            formatValue={(value) => formatPercent(value / 100)} onValueChange={(value) => void update({ veil: value / 100 })} />
        </SettingsSection>
      )}
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" tabIndex={-1} aria-label={t('appearance.background.upload')} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(file); }} />
    </div>
  </>;
}
