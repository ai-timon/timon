'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { BackgroundPage, BackgroundRow } from '@/components/background/background-settings';
import { toast } from 'sonner';
import { fetchMe, type UserPrefs } from '@/lib/auth';
import { sharedGet } from '@/lib/shared-read';
import {
  appearanceOptions,
  layoutSelection,
  themeSelection,
  type AppearanceCatalogRow,
} from '@/lib/appearance-options';
import { useCapabilities } from '@/lib/capabilities';
import { t } from '@/lib/i18n';
import { syncClientPlugins } from '@/lib/plugin-host/loader';
import { loadLayout, saveLayout } from '@/lib/ui-layout-store';
import {
  THEME_VARIANTS, APPEARANCE_SCOPE, APPEARANCE_EVENT, DEFAULT_APPEARANCE,
  ambientShades, appearancePreviewVars, applyGlassAttributes, customPrimaryShades, hslTripleToHex, readNativeAppearance,
  type NativeAppearance,
} from './ui-theme-variants';
import { PillTabs } from '@/components/kit/actions/pill-tabs';
import { Select } from '@/components/kit/actions/select';
import { Switch } from '@/components/kit/actions/switch';
import { SettingsRow } from '@/components/kit/display/settings-row';
import { ColorPicker } from '@/components/kit/settings/color-picker';
import { SettingsSection } from '@/components/kit/settings/settings-section';
import { ResetButton } from '@/components/settings/settings-parts';
import { useColorScheme } from '@/components/theme-provider';
import { GLASS_SCOPES, GLASS_TUNING_ENABLED, type GlassScope } from '@/lib/glass-scope';
import { GlassTuningSettings } from './ui-theme-glass-tuning';
import { DockIconRow } from './ui-theme-dock-icon';
import { GlassProfilesSection } from '@/components/glass-profiles';
import { mascotAnimationPref, useMascotAnimation } from '@/components/mascot/mascot-animation-pref';
import { MASCOT_STYLES, mascotStylePref, useMascotStyle, useWebGL2, type MascotStyle } from '@/components/mascot/mascot-style-pref';

type CatalogPayload = { plugins?: AppearanceCatalogRow[] };

const MASCOT_STYLE_KEYS: Record<MascotStyle, string> = {
  '3d': 'appearance.mascotsStyle3d',
  '2d': 'appearance.mascotsStyle2d',
};

/**
 * "Animate mascots" and "Mascot style": the live states of the agents'
 * mascots (docs/AGENT-MASCOT.md), and whether they are drawn in 3D or 2D.
 */
export function MascotRows(): ReactElement {
  const animate = useMascotAnimation();
  const style = useMascotStyle();
  const webgl2 = useWebGL2();
  const kept = (ok: boolean): void => { if (!ok) toast.error(t('appearance.saveError')); };
  return (
    <>
      <SettingsRow
        variant="switch"
        title={t('appearance.mascotsAnimate')}
        control={(p) => (
          <Switch {...p} checked={animate} onCheckedChange={(v) => { void mascotAnimationPref().set(v).then(kept); }} data-mascot-animation-switch="" />
        )}
      />
      <SettingsRow
        variant="segmented"
        title={t('appearance.mascotsStyle')}
        description={webgl2 ? undefined : <span data-mascot-style-no-webgl="">{t('appearance.mascotsStyleNoWebgl')}</span>}
        control={({ disabled, ...p }) => (
          <PillTabs {...p} aria-label={t('appearance.mascotsStyle')} aria-disabled={disabled || undefined} size="xs" data-choice="mascot-style"
            options={MASCOT_STYLES.map((id) => ({ value: id, label: t(MASCOT_STYLE_KEYS[id]) }))}
            value={style} onValueChange={(id) => { void mascotStylePref().set(id as MascotStyle).then(kept); }} />
        )}
      />
    </>
  );
}

/** The fields `applyGlassAttributes` mirrors onto <html>. */
const GLASS_ATTRIBUTE_FIELDS = new Set<string>(['glass', 'glassBubbles', 'glassScope', 'widgetsBorderless', 'widgetsTransparent']);

/** The native canvas of each scheme (`--surface-0`), seeding a picker that holds no colour yet. */
const NATIVE_CANVAS = { dark: hslTripleToHex('220 12% 11%'), light: hslTripleToHex('220 14% 97%') } as const;

/** Theme or layout. One option alone is a state, not a choice. */
function ChoiceRow({ name, title, empty, options, value, disabled, onChoose }: {
  name: string;
  title: string;
  empty: string;
  options: readonly { id: string; label: string }[];
  value: string;
  disabled: boolean;
  onChoose: (id: string) => void;
}): ReactElement {
  const chosen = options.find((option) => option.id === value);
  if (options.length < 2) {
    return <SettingsRow variant="value" data-appearance-choice={name} title={title} description={options.length === 0 ? empty : undefined}
      control={() => <span className="text-kit-ui text-kit-muted-foreground">{(chosen ?? options[0])?.label}</span>} />;
  }
  return <SettingsRow variant="select" data-appearance-choice={name} title={title} disabled={disabled}
    control={(p) => <Select {...p} size="sm" value={chosen ? value : ''} options={options.map(({ id, label }) => ({ value: id, label }))} onValueChange={onChoose} />} />;
}

/** The colours a value gives the page, side by side. */
function Shades({ title, colors }: { title: string; colors: readonly string[] }): ReactElement {
  return (
    <span title={title} className="flex items-center gap-1 pt-1">
      {colors.map((color, index) => <span key={index} aria-hidden="true" className="size-3 rounded-full" style={{ background: `hsl(${color})` }} />)}
    </span>
  );
}

/**
 * Own settings category of `@timon/ui-theme` (`settings.section`). One
 * Appearance screen lists both themes and layouts; the topbar moon/sun
 * toggle writes `scheme` on its own, outside this page.
 */
export function AppearanceSettings(): ReactElement {
  const caps = useCapabilities();
  const { scheme, setScheme } = useColorScheme();
  const [native, setNative] = useState<NativeAppearance>(DEFAULT_APPEARANCE);
  const [variantReady, setVariantReady] = useState(false);
  useEffect(() => { void loadLayout({ scope: APPEARANCE_SCOPE, storage: null }).then((out) => {
    if (!out.ok) return;
    const loaded = readNativeAppearance(out.raw);
    nativeRef.current = loaded;
    committedRef.current = loaded;
    setNative(loaded);
    setVariantReady(true);
  }); }, []);
  // A profile applied from the Customize interface menu writes the row from
  // outside: follow it, unless a drag of this screen is still in flight.
  useEffect(() => {
    const onExternal = (event: Event) => {
      if (previewFrame.current !== null || Object.keys(pendingPatch.current).length > 0) return;
      const next = readNativeAppearance((event as CustomEvent).detail);
      nativeRef.current = next;
      committedRef.current = next;
      setNative(next);
    };
    window.addEventListener(APPEARANCE_EVENT, onExternal);
    return () => window.removeEventListener(APPEARANCE_EVENT, onExternal);
  }, []);
  const variant = native.variant;
  // Always the whole row: the scope holds variant, colour and glass together,
  // and a write of one field alone would erase the others.
  // `nativeRef` runs ahead of the render during a drag (the latest pixel);
  // `committedRef` is the row last handed to the theme.
  const nativeRef = useRef(native);
  const committedRef = useRef(native);
  // A drag paints inline custom properties on <html>, at most once a frame;
  // the theme's stylesheet is rewritten once, when the row is written.
  const previewFrame = useRef<number | null>(null);
  const previewKeys = useRef<string[]>([]);
  const paintPreview = (next: NativeAppearance) => {
    const root = document.documentElement;
    const vars = appearancePreviewVars(next, root.classList.contains('light') ? 'light' : 'dark');
    for (const key of previewKeys.current) if (!(key in vars)) root.style.removeProperty(key);
    for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value);
    previewKeys.current = Object.keys(vars);
  };
  const clearPreview = () => {
    if (previewFrame.current !== null) { cancelAnimationFrame(previewFrame.current); previewFrame.current = null; }
    const keys = previewKeys.current;
    previewKeys.current = [];
    if (keys.length === 0) return;
    // Two frames: the theme's new stylesheet is painted before the inline values leave, so nothing flashes back.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (previewKeys.current.length > 0) return;
      for (const key of keys) document.documentElement.style.removeProperty(key);
    }));
  };
  const persistNative = async (patch: Partial<NativeAppearance>) => {
    // Changing the site-wide widget style dates it: every widget's own choice made
    // before now gives way to it, on every page, without opening a single layout.
    const restyles = 'widgetsBorderless' in patch || 'widgetsTransparent' in patch;
    const next = { ...nativeRef.current, ...patch, ...(restyles ? { widgetsStyleAt: Date.now() } : {}) };
    const previous = committedRef.current;
    // Only a switch of the glass or of the widget style concerns <html>'s
    // attributes; announcing it re-renders every widget, so a colour does not.
    const restyled = Object.keys(patch).some((key) => GLASS_ATTRIBUTE_FIELDS.has(key));
    setNative(next);
    nativeRef.current = next;
    committedRef.current = next;
    window.dispatchEvent(new CustomEvent(APPEARANCE_EVENT, { detail: next }));
    if (restyled) applyGlassAttributes(next);
    clearPreview();
    const ok = await saveLayout(next, { scope: APPEARANCE_SCOPE, storage: null });
    if (ok) return;
    toast.error(t('appearance.saveError'));
    setNative(previous);
    nativeRef.current = previous;
    committedRef.current = previous;
    window.dispatchEvent(new CustomEvent(APPEARANCE_EVENT, { detail: previous }));
    if (restyled) applyGlassAttributes(previous);
  };
  const chooseVariant = async (id: NativeAppearance['variant']) => {
    setSaving(true);
    await persistNative({ variant: id });
    setSaving(false);
  };
  // Pickers and sliders fire on every pixel of a drag: the page previews it
  // through inline properties, the row is written once the hand stops.
  const primaryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPatch = useRef<Partial<NativeAppearance>>({});
  const previewPatch = (patch: Partial<NativeAppearance>) => {
    // The state follows at once: a controlled input whose state lags is put
    // back to its old value by React, and the picker jumps under the hand.
    nativeRef.current = { ...nativeRef.current, ...patch };
    setNative(nativeRef.current);
    if (previewFrame.current === null) previewFrame.current = requestAnimationFrame(() => {
      previewFrame.current = null;
      paintPreview(nativeRef.current);
    });
    pendingPatch.current = { ...pendingPatch.current, ...patch };
    if (primaryTimer.current) clearTimeout(primaryTimer.current);
    primaryTimer.current = setTimeout(() => { const flushed = pendingPatch.current; pendingPatch.current = {}; void persistNative(flushed); }, 400);
  };
  const previewPrimary = (hex: string) => previewPatch({ primary: hex });
  // A reset writes at once: a pending drag of the same field must not land after it.
  const resetField = (patch: Partial<NativeAppearance>) => {
    if (primaryTimer.current) clearTimeout(primaryTimer.current);
    const flushed = { ...pendingPatch.current, ...patch };
    pendingPatch.current = {};
    void persistNative(flushed);
  };
  useEffect(() => () => {
    if (primaryTimer.current) clearTimeout(primaryTimer.current);
    if (previewFrame.current !== null) cancelAnimationFrame(previewFrame.current);
    for (const key of previewKeys.current) document.documentElement.style.removeProperty(key);
  }, []);
  const activeVariant = THEME_VARIANTS.find((v) => v.id === variant) ?? THEME_VARIANTS[1];
  const pickerValue = native.primary ?? hslTripleToHex(scheme === 'light' ? activeVariant.light : activeVariant.dark);
  const shades = native.primary ? customPrimaryShades(native.primary) : null;
  const [catalog, setCatalog] = useState<AppearanceCatalogRow[]>([]);
  const [prefs, setPrefs] = useState<UserPrefs | null>(null);
  const [saving, setSaving] = useState(false);
  const [backgroundOpen, setBackgroundOpen] = useState(false);

  const load = useCallback(async () => {
    const [me, pluginsRes] = await Promise.all([
      fetchMe(),
      sharedGet('/api/ui/plugins').catch(() => null),
    ]);
    setPrefs(me.prefs);
    if (!pluginsRes?.ok) {
      setCatalog([]);
      return;
    }
    const body = await pluginsRes.json() as CatalogPayload;
    setCatalog(body.plugins ?? []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const themes = useMemo(() => appearanceOptions('theme', caps, catalog), [caps, catalog]);
  const layouts = useMemo(() => appearanceOptions('layout', caps, catalog), [caps, catalog]);
  const selectedTheme = themeSelection(prefs?.theme ?? '', themes);
  const selectedLayout = layoutSelection(prefs?.layout ?? '', layouts);

  const choose = useCallback(async (patch: { theme?: string; layout?: string }) => {
    setSaving(true);
    try {
      const response = await fetch('/api/ui/prefs', {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch), cache: 'no-store',
      });
      if (!response.ok) throw new Error('save failed');
      const body = await response.json() as { prefs?: UserPrefs };
      if (body.prefs) setPrefs(body.prefs);
      await syncClientPlugins();
    } catch { toast.error(t('appearance.saveError')); }
    finally { setSaving(false); }
  }, []);

  const busy = saving || !variantReady;
  const glassScopeKey = (scope: string) => (scope === 'island' ? 'Island' : scope === 'widgets' ? 'Widgets' : 'Both');
  if (backgroundOpen) return <BackgroundPage onBack={() => setBackgroundOpen(false)} />;

  const surface = (field: 'widgetsBorderless' | 'widgetsTransparent' | 'glass' | 'glassBubbles', title: string, description?: string) => (
    <SettingsRow variant="switch" title={title} description={description} disabled={!variantReady}
      control={(p) => <Switch {...p} checked={native[field]} onCheckedChange={(v) => { void persistNative({ [field]: v }); }} data-appearance-switch={field} />} />
  );
  // The accents of the styles, offered in one click: whoever likes a colour keeps the shapes they chose.
  const accents = THEME_VARIANTS.map((v) => ({ value: hslTripleToHex(scheme === 'light' ? v.light : v.dark), label: t(`appearance.variants.${v.id}.name`) }));
  return (
    <div className="flex flex-col gap-5">
      <SettingsSection title={t('appearance.theme')}>
        <SettingsRow variant="segmented" title={t('settingsPages.appearance.mode')}
          control={({ disabled, ...p }) => (
            <PillTabs {...p} aria-label={t('settingsPages.appearance.mode')} aria-disabled={disabled || undefined} size="xs" data-choice="scheme"
              options={(['dark', 'light'] as const).map((id) => ({ value: id, label: t(`settingsPages.appearance.${id}`) }))}
              value={scheme} onValueChange={(id) => setScheme(id === 'light' ? 'light' : 'dark')} />
          )} />
        <ChoiceRow name="theme" title={t('appearance.theme')} empty={t('appearance.emptyThemes')} options={themes} value={selectedTheme}
          disabled={saving} onChoose={(id) => { void choose({ theme: id }); }} />
        <ChoiceRow name="layout" title={t('appearance.layout')} empty={t('appearance.emptyLayouts')} options={layouts} value={selectedLayout}
          disabled={saving} onChoose={(id) => { void choose({ layout: id }); }} />
        <BackgroundRow onOpen={() => setBackgroundOpen(true)} />
      </SettingsSection>
      {/* Another theme brings its own shapes and colours: these are the classic one's. */}
      {selectedTheme === '@timon/ui-theme' && (
        <SettingsSection title={t('appearance.styleTitle')}>
          <SettingsRow variant="select" data-appearance-row="style" title={t('appearance.styleRow')}
            description={t(`appearance.variants.${activeVariant.id}.description`)} disabled={busy}
            control={(p) => (
              <Select {...p} size="sm" value={variant} onValueChange={(id) => { void chooseVariant(id as NativeAppearance['variant']); }}
                options={THEME_VARIANTS.map((v) => ({
                  value: v.id,
                  label: t(`appearance.variants.${v.id}.name`),
                  icon: <span className="size-2 rounded-full" style={{ background: `hsl(${scheme === 'light' ? v.light : v.dark})` }} />,
                }))} />
            )} />
          <SettingsRow variant="select" data-appearance-row="primary" title={t('appearance.primaryTitle')} disabled={busy}
            description={shades ? <Shades title={t('appearance.primaryShades')} colors={[shades.dark, shades.light]} /> : t('appearance.primaryDefault')}
            aside={native.primary ? <ResetButton label={t('appearance.primaryReset')} disabled={saving} onClick={() => resetField({ primary: null })} data-appearance-reset="primary" /> : undefined}
            control={(p) => <ColorPicker {...p} value={pickerValue} swatches={accents} onValueChange={previewPrimary} data-appearance-color="primary" />} />
          {(['dark', 'light'] as const).map((mode) => {
            const field = mode === 'dark' ? 'tintDark' : 'tintLight';
            const value = native[field];
            const levels = value ? ambientShades(value, mode, parseFloat((mode === 'dark' ? activeVariant.borderDark : activeVariant.borderLight).split(' ')[2] ?? '0')) : null;
            return (
              <SettingsRow key={mode} variant="field" data-appearance-row={field} disabled={busy}
                title={t(mode === 'dark' ? 'appearance.tintDarkTitle' : 'appearance.tintLightTitle')}
                description={levels ? (
                  <Shades title={t('appearance.tintLevels')}
                    colors={(['--chrome', '--surface-sunken', '--surface-0', '--surface-1', '--surface-2', '--surface-4', '--border'] as const).map((token) => levels[token] ?? '')} />
                ) : t('appearance.tintNative')}
                aside={value ? <ResetButton label={t('appearance.tintReset')} disabled={saving} onClick={() => resetField({ [field]: null })} data-appearance-reset={field} /> : undefined}
                control={(p) => <ColorPicker {...p} value={value ?? NATIVE_CANVAS[mode]} onValueChange={(hex) => previewPatch({ [field]: hex })} data-appearance-color={field} />} />
            );
          })}
        </SettingsSection>
      )}
      <SettingsSection title={t('settingsPages.appearance.surfaces')}>
        {surface('widgetsBorderless', t('settingsPages.appearance.borderless'))}
        {surface('widgetsTransparent', t('settingsPages.appearance.transparent'))}
        {surface('glass', t('appearance.glassTitle'), t('appearance.glassChrome'))}
        {surface('glassBubbles', t('settingsPages.appearance.glassBubbles'))}
        {/* Where the glass sits: the default each island follows until its menu says otherwise. */}
        <SettingsRow variant="segmented" data-appearance-row="glassScope" title={t('appearance.glassScope')} disabled={!native.glass || !variantReady}
          control={({ disabled, ...p }) => (
            <PillTabs {...p} aria-label={t('appearance.glassScope')} aria-disabled={disabled || undefined} size="xs" data-choice="glass-scope"
              options={GLASS_SCOPES.map((id) => ({ value: id, label: t(`appearance.glassScope${glassScopeKey(id)}`) }))}
              value={native.glassScope} onValueChange={(scope) => { void persistNative({ glassScope: scope as GlassScope }); }} />
          )} />
      </SettingsSection>
      {/* Hidden until finished (`GLASS_TUNING_ENABLED`). */}
      {GLASS_TUNING_ENABLED && <div>
        <GlassTuningSettings
          native={native}
          disabled={(!native.glass && !native.glassBubbles) || !variantReady}
          scheme={scheme === 'light' ? 'light' : 'dark'}
          onPreview={previewPatch}
          onReset={resetField}
        />
        <GlassProfilesSection native={native} onApply={(settings) => resetField(settings)} />
      </div>}
      <SettingsSection title={t('settingsPages.appearance.mascots')}>
        <MascotRows />
        <DockIconRow />
      </SettingsSection>
    </div>
  );
}
