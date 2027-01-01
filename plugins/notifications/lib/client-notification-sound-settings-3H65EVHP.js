import {
  BUILTIN_SOUNDS,
  CUSTOM_ACCEPT,
  CUSTOM_MAX_BYTES,
  CUSTOM_MAX_SECONDS,
  CUSTOM_SOUND,
  DEFAULT_NOTIFICATION_SOUND_PREFS,
  SOUND_EVENTS,
  clampVolume,
  clearCustomSound,
  importCustomSound,
  isSoundChoice,
  listCustomSounds,
  previewSound,
  setEventSound,
  useNotificationSoundPrefs
} from "/api/ui/plugin-bundles/notifications/client-chunk-E6ZRLGB7.js";
import {
  Ellipsis,
  FolderOpen,
  Play,
  X,
  t
} from "/api/ui/plugin-bundles/notifications/client-chunk-PANSROL5.js";

// src/notification-sound-settings.tsx
import { createElement, Fragment, useEffect, useRef, useState } from "react";
import { KitIconButton, KitMenu, KitSelect, KitSettingsRow, KitSlider, KitSwitch } from "@timon/ui";
import { SettingsSection, toast } from "@timon/system";
function NotificationSoundSettings() {
  const { prefs, ready, setPrefs } = useNotificationSoundPrefs();
  const [volume, setVolume] = useState(prefs.volume);
  useEffect(() => {
    setVolume(prefs.volume);
  }, [prefs.volume]);
  const [custom, setCustom] = useState({});
  useEffect(() => {
    let alive = true;
    void listCustomSounds().then((found) => {
      if (alive) setCustom(found);
    });
    return () => {
      alive = false;
    };
  }, []);
  const commitVolume = () => {
    const next = clampVolume(volume);
    if (next !== prefs.volume) setPrefs({ ...prefs, volume: next });
  };
  return /* @__PURE__ */ createElement(SettingsSection, { "data-notification-sound-settings": true, title: t("notifications.sounds.title"), scope: t("notifications.sounds.scope") }, /* @__PURE__ */ createElement("div", { className: "px-4 py-3" }, /* @__PURE__ */ createElement(
    KitSlider,
    {
      label: t("notifications.sounds.volume"),
      min: 0,
      max: 100,
      step: 5,
      value: volume,
      disabled: !ready,
      formatValue: (value) => value === 0 ? t("notifications.sounds.muted") : `${value} %`,
      onValueChange: (value) => setVolume(clampVolume(value)),
      onPointerUp: commitVolume,
      onKeyUp: commitVolume,
      onBlur: commitVolume
    }
  ), /* @__PURE__ */ createElement("p", { className: "mt-1 text-kit-small text-kit-muted-foreground" }, t("notifications.sounds.hint"))), SOUND_EVENTS.map((event) => /* @__PURE__ */ createElement(
    EventRow,
    {
      key: event,
      event,
      enabled: prefs.events[event].enabled,
      sound: prefs.events[event].sound,
      volume,
      disabled: !ready,
      customName: custom[event]?.name ?? null,
      toast: event === "taskStarted" ? { enabled: prefs.taskStartedToast, onChange: (taskStartedToast) => setPrefs({ ...prefs, taskStartedToast }) } : null,
      onEnabled: (enabled) => setPrefs(setEventSound(prefs, event, { enabled })),
      onSound: (sound) => setPrefs(setEventSound(prefs, event, { sound })),
      onImported: (name) => {
        setCustom((c) => ({ ...c, [event]: { name, size: 0 } }));
        setPrefs(setEventSound(prefs, event, { sound: CUSTOM_SOUND }));
      },
      onCleared: () => {
        setCustom((c) => {
          const { [event]: _gone, ...rest } = c;
          return rest;
        });
        if (prefs.events[event].sound === CUSTOM_SOUND) {
          setPrefs(setEventSound(prefs, event, { sound: DEFAULT_NOTIFICATION_SOUND_PREFS.events[event].sound }));
        }
      }
    }
  )));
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
  onCleared
}) {
  const picker = useRef(null);
  const [busy, setBusy] = useState(false);
  const label = t(`notifications.sounds.event.${event}.label`);
  const soundName = sound === CUSTOM_SOUND ? customName || t("notifications.sounds.custom.option") : t(`notifications.sounds.name.${sound}`);
  const onFile = async (file) => {
    if (!file || busy) return;
    setBusy(true);
    try {
      const outcome = await importCustomSound(event, file);
      if (outcome.ok) {
        onImported(outcome.name);
        return;
      }
      toast.error(t(`notifications.sounds.custom.error.${outcome.reason}`, {
        seconds: CUSTOM_MAX_SECONDS,
        kib: CUSTOM_MAX_BYTES / 1024
      }));
    } finally {
      setBusy(false);
      if (picker.current) picker.current.value = "";
    }
  };
  const listen = () => previewSound(sound, volume, event);
  const more = t("notifications.sounds.more", { event: label });
  return /* @__PURE__ */ createElement(Fragment, null, /* @__PURE__ */ createElement(
    KitSettingsRow,
    {
      "data-sound-event": event,
      variant: "switch",
      title: label,
      hint: t(`notifications.sounds.event.${event}.description`),
      aside: /* @__PURE__ */ createElement(Fragment, null, /* @__PURE__ */ createElement(
        "input",
        {
          ref: picker,
          type: "file",
          accept: CUSTOM_ACCEPT,
          hidden: true,
          "data-sound-file": event,
          onChange: (e) => void onFile(e.target.files?.[0])
        }
      ), /* @__PURE__ */ createElement(
        KitMenu,
        {
          title: more,
          trigger: /* @__PURE__ */ createElement(KitIconButton, { size: "sm", icon: /* @__PURE__ */ createElement(Ellipsis, null), "aria-label": more, disabled: disabled || busy, className: "text-kit-muted-foreground" }),
          groups: [{ items: [
            { label: t("notifications.sounds.listen", { sound: soundName }), icon: /* @__PURE__ */ createElement(Play, null), onSelect: listen, disabledReason: volume === 0 ? t("notifications.sounds.muted") : void 0 },
            { label: t("notifications.sounds.custom.browse", { event: label }), icon: /* @__PURE__ */ createElement(FolderOpen, null), onSelect: () => picker.current?.click() },
            ...customName === null ? [] : [{
              label: t("notifications.sounds.custom.clear", { name: customName || t("notifications.sounds.custom.option") }),
              icon: /* @__PURE__ */ createElement(X, null),
              onSelect: () => {
                void clearCustomSound(event).then((ok) => {
                  if (ok) onCleared();
                });
              }
            }]
          ] }]
        }
      ), enabled && /* @__PURE__ */ createElement("span", { className: "me-2" }, /* @__PURE__ */ createElement(
        KitSelect,
        {
          size: "sm",
          className: "max-w-40",
          "aria-label": `${t("notifications.sounds.sound")} · ${label}`,
          value: sound,
          disabled,
          onValueChange: (value) => {
            if (isSoundChoice(value)) onSound(value);
          },
          options: [
            ...BUILTIN_SOUNDS.map((option) => ({ value: option, label: t(`notifications.sounds.name.${option}`) })),
            ...customName === null ? [] : [{ value: CUSTOM_SOUND, label: customName || t("notifications.sounds.custom.option") }]
          ]
        }
      ))),
      control: (p) => /* @__PURE__ */ createElement(KitSwitch, { ...p, disabled, checked: enabled, onCheckedChange: onEnabled })
    }
  ), toastSetting && /* @__PURE__ */ createElement(
    KitSettingsRow,
    {
      "data-sound-toast": event,
      variant: "switch",
      title: t(`notifications.sounds.event.${event}.toast`),
      description: t(`notifications.sounds.event.${event}.toastDescription`),
      control: (p) => /* @__PURE__ */ createElement(KitSwitch, { ...p, disabled, checked: toastSetting.enabled, onCheckedChange: toastSetting.onChange })
    }
  ));
}
export {
  NotificationSoundSettings
};
