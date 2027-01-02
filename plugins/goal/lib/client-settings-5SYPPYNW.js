import {
  t
} from "/api/ui/plugin-bundles/goal/client-chunk-23QNXISU.js";

// src/settings.tsx
import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { Button, KitSettingsRow } from "@timon/ui";
import { actingUser, ModelPickerPopover, NumberField, SettingsSection, toast, useMe } from "@timon/system";
var DEFAULTS = { maxHours: 4, maxTurns: 0, stallTurns: 3, switchPercent: 90, judgeBackend: "", judgeModel: "" };
function read(body) {
  const rows = body?.settings;
  if (!Array.isArray(rows)) return null;
  const values = { ...DEFAULTS };
  for (const { key, value } of rows) {
    if (key in DEFAULTS && typeof value === typeof DEFAULTS[key]) values[key] = value;
  }
  return values;
}
function GoalSettings({ settings }) {
  const [values, setValues] = useState(null);
  const [unreadable, setUnreadable] = useState(false);
  const [refused, setRefused] = useState({});
  const me = useMe();
  const locked = actingUser(me)?.is_superadmin !== true;
  const load = useCallback(async () => {
    setUnreadable(false);
    const next = read(await settings.get().catch(() => null));
    if (next) setValues(next);
    else setUnreadable(true);
  }, [settings]);
  useEffect(() => {
    void load();
  }, [load]);
  const queue = useRef(Promise.resolve());
  const save = (changes) => {
    setValues((now) => now && Object.assign({}, now, ...changes));
    queue.current = queue.current.then(async () => {
      for (const change of changes) {
        for (const [key, value] of Object.entries(change)) {
          const response = await settings.set(key, value).catch(() => null);
          if (!response?.ok) {
            toast.error(t("settings.saveError"));
            await load();
            return;
          }
        }
      }
      toast.success(t("settings.saved"));
    });
  };
  if (!values) {
    return unreadable ? /* @__PURE__ */ createElement("div", { role: "alert", className: "flex items-center gap-3 text-[13px] text-muted-foreground" }, t("settings.unreadable"), /* @__PURE__ */ createElement(Button, { type: "button", size: "sm", variant: "secondary", onClick: () => void load() }, t("settings.retry"))) : /* @__PURE__ */ createElement("p", { role: "status", className: "text-[13px] text-muted-foreground" }, t("settings.loading"));
  }
  const number = (key, hint, bounds) => /* @__PURE__ */ createElement(
    KitSettingsRow,
    {
      variant: "field",
      title: t(`settings.${key}`),
      description: hint,
      disabled: locked,
      error: refused[key] ?? void 0,
      control: (props) => /* @__PURE__ */ createElement(
        NumberField,
        {
          ...props,
          ...bounds,
          value: values[key],
          onValueChange: (value) => save([{ [key]: value }]),
          onRefusal: (reason) => setRefused((now) => ({ ...now, [key]: reason }))
        }
      )
    }
  );
  const judge = values.judgeBackend ? { backend: values.judgeBackend, model: values.judgeModel } : null;
  return /* @__PURE__ */ createElement("div", { className: "flex max-w-3xl flex-col gap-6" }, me && locked && /* @__PURE__ */ createElement("p", { className: "text-[12.5px] text-muted-foreground" }, t("settings.locked")), /* @__PURE__ */ createElement(SettingsSection, { title: t("settings.bounds"), scope: t("settings.next") }, number("maxHours", t("settings.maxHoursHint"), { min: 0.25, max: 24, step: 1 }), number("maxTurns", void 0, { min: 1, max: 1e4, integer: true, zero: { label: t("settings.noLimit"), start: 20 } }), number("stallTurns", t("settings.stallTurnsHint"), { min: 1, max: 5, integer: true })), /* @__PURE__ */ createElement(SettingsSection, { title: t("settings.providers") }, number("switchPercent", t("settings.switchPercentHint"), { min: 50, max: 95, step: 5, unit: "%" }), /* @__PURE__ */ createElement(
    KitSettingsRow,
    {
      variant: "select",
      title: t("settings.judge"),
      description: t("settings.judgeHint"),
      disabled: locked,
      control: () => /* @__PURE__ */ createElement(
        ModelPickerPopover,
        {
          value: judge,
          onChange: (pick) => save([{ judgeModel: "" }, { judgeBackend: pick?.backend ?? "" }, ...pick ? [{ judgeModel: pick.model }] : []]),
          inherit: { label: t("settings.judgeAuto"), hint: t("settings.judgeAutoHint") },
          disabled: locked,
          label: t("settings.judge"),
          triggerClassName: "h-kit-button-height-sm max-w-56 rounded-full bg-[color:var(--kit-fill)] px-3 [--kit-fill:var(--kit-surface-sunken)]"
        }
      )
    }
  )));
}
export {
  GoalSettings
};
