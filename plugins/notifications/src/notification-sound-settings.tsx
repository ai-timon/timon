import { createElement, Fragment, useEffect, useRef, useState, type ReactElement } from 'react';
import { FolderOpen, MoreHorizontal, Play, X } from 'lucide-react';
import { KitIconButton, KitMenu, KitSelect, KitSettingsRow, KitSlider, KitSwitch } from '@timon/ui';
import { SettingsSection, toast } from '@timon/system';
import {
  CUSTOM_ACCEPT,
  CUSTOM_MAX_BYTES,
  CUSTOM_MAX_SECONDS,
  clearCustomSound,
  importCustomSound,
  listCustomSounds,
  type CustomSounds,
} from './notification-custom-sounds.js';
import { previewSound } from './notification-sound-player.js';
import {
  BUILTIN_SOUNDS,
  SOUND_EVENTS,
  clampVolume,
  DEFAULT_NOTIFICATION_SOUND_PREFS,
  CUSTOM_SOUND,
  isSoundChoice,
  setEventSound,
  type SoundChoice,
  type SoundEvent,
} from './notification-sounds.js';
import { t } from './strings.js';
import { useNotificationSoundPrefs } from './use-notification-sound-prefs.js';

/** Grafted in Settings › Notifications (`settings.notifications`). */
export function NotificationSoundSettings(): ReactElement {
  const { prefs, ready, setPrefs } = useNotificationSoundPrefs();
  // The slider is a draft: storing every step of a drag would send a write
  // per pixel.
  const [volume, setVolume] = useState(prefs.volume);
  useEffect(() => { setVolume(prefs.volume); }, [prefs.volume]);
  // The files this account imported: which events have one, and how it is called.
  const [custom, setCustom] = useState<CustomSounds>({});
  useEffect(() => {
    let alive = true;
    void listCustomSounds().then((found) => { if (alive) setCustom(found); });
    return () => { alive = false; };
  }, []);
  const commitVolume = (): void => {
    const next = clampVolume(volume);
    if (next !== prefs.volume) setPrefs({ ...prefs, volume: next });
  };

  return (
    <SettingsSection data-notification-sound-settings title={t('notifications.sounds.title')} scope={t('notifications.sounds.scope')}>
      <div className="px-4 py-3">
        <KitSlider label={t('notifications.sounds.volume')} min={0} max={100} step={5} value={volume} disabled={!ready}
          formatValue={(value: number) => (value === 0 ? t('notifications.sounds.muted') : `${value} %`)}
          onValueChange={(value: number) => setVolume(clampVolume(value))}
          onPointerUp={commitVolume} onKeyUp={commitVolume} onBlur={commitVolume} />
        <p className="mt-1 text-kit-small text-kit-muted-foreground">{t('notifications.sounds.hint')}</p>
      </div>
        {SOUND_EVENTS.map((event) => (
          <EventRow
            key={event}
            event={event}
            enabled={prefs.events[event].enabled}
            sound={prefs.events[event].sound}
            volume={volume}
            disabled={!ready}
            customName={custom[event]?.name ?? null}
            toast={event === 'taskStarted'
              ? { enabled: prefs.taskStartedToast, onChange: (taskStartedToast) => setPrefs({ ...prefs, taskStartedToast }) }
              : null}
            onEnabled={(enabled) => setPrefs(setEventSound(prefs, event, { enabled }))}
            onSound={(sound) => setPrefs(setEventSound(prefs, event, { sound }))}
            onImported={(name) => {
              setCustom((c) => ({ ...c, [event]: { name, size: 0 } }));
              setPrefs(setEventSound(prefs, event, { sound: CUSTOM_SOUND }));
            }}
            onCleared={() => {
              setCustom((c) => { const { [event]: _gone, ...rest } = c; return rest; });
              if (prefs.events[event].sound === CUSTOM_SOUND) {
                setPrefs(setEventSound(prefs, event, { sound: DEFAULT_NOTIFICATION_SOUND_PREFS.events[event].sound }));
              }
            }}
          />
        ))}
    </SettingsSection>
  );
}

function EventRow({
  event,
  enabled,
  sound,
  volume,
  disabled,
  customName,
  toast: toastSetting,
  onEnabled,
  onSound,
  onImported,
  onCleared,
}: {
  event: SoundEvent;
  enabled: boolean;
  sound: SoundChoice;
  volume: number;
  disabled: boolean;
  /** Name of the file imported for this event; `null` when none. */
  customName: string | null;
  /** The on-screen notice this event may show besides its sound; `null` when none. */
  toast: { enabled: boolean; onChange: (enabled: boolean) => void } | null;
  onEnabled: (enabled: boolean) => void;
  onSound: (sound: SoundChoice) => void;
  onImported: (name: string) => void;
  onCleared: () => void;
}): ReactElement {
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const label = t(`notifications.sounds.event.${event}.label`);
  const soundName = sound === CUSTOM_SOUND
    ? (customName || t('notifications.sounds.custom.option'))
    : t(`notifications.sounds.name.${sound}`);

  const onFile = async (file: File | undefined): Promise<void> => {
    if (!file || busy) return;
    setBusy(true);
    try {
      const outcome = await importCustomSound(event, file);
      if (outcome.ok) { onImported(outcome.name); return; }
      toast.error(t(`notifications.sounds.custom.error.${outcome.reason}`, {
        seconds: CUSTOM_MAX_SECONDS,
        kib: CUSTOM_MAX_BYTES / 1024,
      }));
    } finally {
      setBusy(false);
      if (picker.current) picker.current.value = '';
    }
  };
  const listen = (): void => previewSound(sound, volume, event);
  const more = t('notifications.sounds.more', { event: label });
  return (
    <Fragment>
      <KitSettingsRow
        data-sound-event={event}
        variant="switch"
        title={label}
        hint={t(`notifications.sounds.event.${event}.description`)}
        aside={<>
          <input
            ref={picker}
            type="file"
            accept={CUSTOM_ACCEPT}
            hidden
            data-sound-file={event}
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <KitMenu title={more} trigger={<KitIconButton size="sm" icon={<MoreHorizontal />} aria-label={more} disabled={disabled || busy} className="text-kit-muted-foreground" />}
            groups={[{ items: [
              { label: t('notifications.sounds.listen', { sound: soundName }), icon: <Play />, onSelect: listen, disabledReason: volume === 0 ? t('notifications.sounds.muted') : undefined },
              { label: t('notifications.sounds.custom.browse', { event: label }), icon: <FolderOpen />, onSelect: () => picker.current?.click() },
              ...(customName === null ? [] : [{
                label: t('notifications.sounds.custom.clear', { name: customName || t('notifications.sounds.custom.option') }),
                icon: <X />,
                onSelect: () => { void clearCustomSound(event).then((ok) => { if (ok) onCleared(); }); },
              }]),
            ] }]} />
          {/* No sound to choose for an event that makes none. */}
          {enabled && (
            <span className="me-2">
              <KitSelect size="sm" className="max-w-40" aria-label={`${t('notifications.sounds.sound')} · ${label}`} value={sound} disabled={disabled}
                onValueChange={(value: string) => { if (isSoundChoice(value)) onSound(value); }}
                options={[
                  ...BUILTIN_SOUNDS.map((option) => ({ value: option, label: t(`notifications.sounds.name.${option}`) })),
                  ...(customName === null ? [] : [{ value: CUSTOM_SOUND, label: customName || t('notifications.sounds.custom.option') }]),
                ]} />
            </span>
          )}
        </>}
        control={(p) => <KitSwitch {...p} disabled={disabled} checked={enabled} onCheckedChange={onEnabled} />}
      />
      {toastSetting && (
        <KitSettingsRow
          data-sound-toast={event}
          variant="switch"
          title={t(`notifications.sounds.event.${event}.toast`)}
          description={t(`notifications.sounds.event.${event}.toastDescription`)}
          control={(p) => <KitSwitch {...p} disabled={disabled} checked={toastSetting.enabled} onCheckedChange={toastSetting.onChange} />}
        />
      )}
    </Fragment>
  );
}
