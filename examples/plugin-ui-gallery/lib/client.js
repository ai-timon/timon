// src/client.tsx
import React7, { useState as useState6 } from "react";
import {
  KitButton as Button6,
  KitLogo as Logo2,
  KitPillTabs as PillTabs2,
  KitInput as Input4,
  KitIconButton as IconButton3,
  KitCount as Count4,
  KitSheet as Sheet3,
  KitStatePanel as StatePanel2
} from "@timon/ui";

// src/shared.tsx
import React from "react";
import { createTranslator, KitAgentHead, KitSheet } from "@timon/ui";
var t = createTranslator({
  en: {
    gallery: "Component gallery",
    find: "Find a component",
    empty: "No matching components",
    actions: "Actions and input",
    display: "Display and states",
    overlays: "Overlays and navigation",
    conversation: "Conversation",
    product: "Agents and workspace",
    theme: "Theme",
    width: "Preview width",
    light: "Light",
    dark: "Dark",
    wide: "Desktop",
    phone: "Phone",
    reset: "Reset",
    next: "Next",
    prev: "Previous",
    choose: "Components",
    count: "{count} components"
  },
  fr: {
    gallery: "Galerie de composants",
    find: "Chercher un composant",
    empty: "Aucun résultat",
    actions: "Actions et saisie",
    display: "Affichage et états",
    overlays: "Surcouches et navigation",
    conversation: "Conversation",
    product: "Agents et espace de travail",
    theme: "Thème",
    width: "Largeur",
    light: "Clair",
    dark: "Sombre",
    wide: "Bureau",
    phone: "Téléphone",
    reset: "Réinitialiser",
    next: "Suivant",
    prev: "Précédent",
    choose: "Composants",
    count: "{count} composants"
  }
});
var states = ["working", "waiting", "done", "blocked", "idle"];
var agents = states.map((state, index) => ({
  name: ["Sable", "Indigo", "Moss", "Plum", "Maple"][index],
  state
}));
var sable = agents[0];
var head = /* @__PURE__ */ React.createElement(KitAgentHead, { ...sable, size: 32 });
var options = (...labels) => labels.map((label) => ({ label, value: label }));
var views = options("List", "Board", "Map");
var sheet = (content, close) => /* @__PURE__ */ React.createElement(KitSheet, { open: true, title: "Atlas", onOpenChange: (open) => {
  if (!open) close();
} }, content);
function Icon({ path }) {
  return /* @__PURE__ */ React.createElement(
    "svg",
    {
      "aria-hidden": "true",
      width: "18",
      height: "18",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.8",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    },
    /* @__PURE__ */ React.createElement("path", { d: path })
  );
}
var plus = /* @__PURE__ */ React.createElement(Icon, { path: "M12 5v14M5 12h14" });
var star = /* @__PURE__ */ React.createElement(Icon, { path: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.3-5.5-3-5.5 3 1-6.3L3 9.6l6.2-.9Z" });
var search = /* @__PURE__ */ React.createElement(Icon, { path: "M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 0 0 15 0ZM16 16l5 5" });
function Row({ label, children }) {
  return /* @__PURE__ */ React.createElement("section", { style: {
    minWidth: 0,
    display: "grid",
    gap: 16,
    padding: "clamp(16px, 3vw, 28px)",
    background: "var(--kit-surface-0)",
    borderRadius: "var(--kit-radius-island)"
  } }, /* @__PURE__ */ React.createElement("h3", { style: { color: "var(--kit-muted-foreground)", fontSize: 14, fontWeight: 500 } }, label), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, minWidth: 0 } }, children));
}
function Stack({ children }) {
  return /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gap: 16, width: "100%", minWidth: 0 } }, children);
}

// src/actions.tsx
import React2, { useState } from "react";
import {
  KitButton as Button,
  KitIconButton as IconButton,
  KitInput as Input,
  KitTextarea as Textarea,
  KitSelect as Select,
  KitPillTabs as PillTabs,
  KitSwitch as Switch,
  KitCheckbox as Checkbox,
  KitRadio as Radio,
  KitSlider as Slider,
  KitSearchTrigger as SearchTrigger,
  KitTooltip as Tooltip,
  KitKbd as Kbd,
  KitCommandPalette as CommandPalette
} from "@timon/ui";
var actions = {
  Button({ report }) {
    return /* @__PURE__ */ React2.createElement(React2.Fragment, null, /* @__PURE__ */ React2.createElement(Row, { label: "Priority" }, /* @__PURE__ */ React2.createElement(Button, { variant: "primary", icon: plus, onClick: () => report("Draft created") }, "Create draft"), /* @__PURE__ */ React2.createElement(Button, { onClick: () => report("Draft saved") }, "Save"), /* @__PURE__ */ React2.createElement(Button, { variant: "ghost", onClick: () => report("Canceled") }, "Cancel"), /* @__PURE__ */ React2.createElement(Button, { variant: "link", onClick: () => report("Version 3 · Alex") }, "View history")), /* @__PURE__ */ React2.createElement(Row, { label: "Sizes" }, ["sm", "md", "lg"].map((size) => /* @__PURE__ */ React2.createElement(Button, { key: size, size, onClick: () => report(size) }, "Preview"))), /* @__PURE__ */ React2.createElement(Row, { label: "Busy · unavailable · destructive" }, /* @__PURE__ */ React2.createElement(Button, { loading: true }, "Saving"), /* @__PURE__ */ React2.createElement(Button, { disabled: true }, "Publish"), /* @__PURE__ */ React2.createElement(Button, { variant: "danger", onClick: () => report("Demo only · nothing was deleted") }, "Delete draft"), /* @__PURE__ */ React2.createElement("span", null, "Review the draft before publishing.")));
  },
  IconButton({ report }) {
    return /* @__PURE__ */ React2.createElement(Row, { label: "Hover or focus for a name" }, ["primary", "secondary", "ghost"].map((variant) => /* @__PURE__ */ React2.createElement(
      IconButton,
      {
        key: variant,
        variant,
        "aria-label": "Add note",
        icon: plus,
        onClick: () => report("Note added"),
        tooltip: (trigger, label) => /* @__PURE__ */ React2.createElement(Tooltip, { label }, trigger)
      }
    )), /* @__PURE__ */ React2.createElement(IconButton, { "aria-label": "Saving", loading: true, icon: star }), /* @__PURE__ */ React2.createElement(IconButton, { "aria-label": "Saved", disabled: true, icon: star }));
  },
  Input() {
    return /* @__PURE__ */ React2.createElement(Row, { label: "Empty · filled · invalid · busy · disabled" }, /* @__PURE__ */ React2.createElement(Stack, null, /* @__PURE__ */ React2.createElement(Input, { label: "Search", icon: search, placeholder: "Find a note", type: "search" }), /* @__PURE__ */ React2.createElement(Input, { label: "Workspace", defaultValue: "Atlas", help: "Visible to the team" }), /* @__PURE__ */ React2.createElement(Input, { label: "Address", defaultValue: "alex@", error: "Enter a complete email address." }), /* @__PURE__ */ React2.createElement(Input, { label: "Folder", loading: true, defaultValue: "Sketches" }), /* @__PURE__ */ React2.createElement(Input, { label: "Owner", disabled: true, defaultValue: "Alex" })));
  },
  Textarea() {
    return /* @__PURE__ */ React2.createElement(Row, { label: "Free text · counter · invalid" }, /* @__PURE__ */ React2.createElement(Stack, null, /* @__PURE__ */ React2.createElement(Textarea, { label: "Brief", placeholder: "What should change?" }), /* @__PURE__ */ React2.createElement(Textarea, { label: "Summary", variant: "with-counter", limit: 80, defaultValue: "Make the route easy to follow." }), /* @__PURE__ */ React2.createElement(Textarea, { label: "Notes", error: "Add a note before saving.", required: true })));
  },
  Select() {
    const [value, change] = useState("Atlas");
    const choices = options("Atlas", "Delta", "Ember", "Forest", "Harbor", "Lake", "Orchard", "Peak", "Summit", "Trail", "Valley");
    return /* @__PURE__ */ React2.createElement(Row, { label: "11 options · searchable on a phone" }, /* @__PURE__ */ React2.createElement(Stack, null, /* @__PURE__ */ React2.createElement(Select, { label: "Project", options: choices, value, onValueChange: change, sheet }), /* @__PURE__ */ React2.createElement(Select, { label: "Destination", options: choices, value: "", onValueChange: change, sheet, error: "Choose a destination.", disabled: true })));
  },
  PillTabs() {
    const [value, change] = useState("Board");
    return /* @__PURE__ */ React2.createElement(Row, { label: "Regular · compact · unavailable" }, /* @__PURE__ */ React2.createElement(Stack, null, ["md", "sm"].map((size) => /* @__PURE__ */ React2.createElement(
      PillTabs,
      {
        key: size,
        size,
        "aria-label": "Layout",
        value,
        onValueChange: change,
        options: [...views, { value: "extra", label: "Grid", disabled: true }]
      }
    ))));
  },
  Switch() {
    const [on, set] = useState(true);
    return /* @__PURE__ */ React2.createElement(Row, { label: "Immediate settings" }, /* @__PURE__ */ React2.createElement(Stack, null, /* @__PURE__ */ React2.createElement(Switch, { label: "Show badges", checked: on, onCheckedChange: set }), /* @__PURE__ */ React2.createElement(Switch, { label: "Hide badges", checked: !on, onCheckedChange: (hide) => set(!hide) }), /* @__PURE__ */ React2.createElement(Switch, { label: "Managed by your team", checked: false, onCheckedChange: set, disabled: true })));
  },
  Checkbox() {
    const [selected, set] = useState([true, false]);
    return /* @__PURE__ */ React2.createElement(Row, { label: "Select one or both" }, /* @__PURE__ */ React2.createElement(Stack, null, /* @__PURE__ */ React2.createElement(
      Checkbox,
      {
        label: "All files",
        checked: selected.every(Boolean) || (selected.some(Boolean) ? "mixed" : false),
        onChange: (event) => set(selected.map(() => event.target.checked))
      }
    ), selected.map((checked, i) => /* @__PURE__ */ React2.createElement(
      Checkbox,
      {
        key: i,
        label: i ? "Map.svg" : "Route.md",
        checked,
        onChange: () => set(selected.map((v, j) => i === j ? !v : v))
      }
    )), /* @__PURE__ */ React2.createElement(Checkbox, { label: "Archive", disabled: true, help: "Read only" })));
  },
  Radio: () => /* @__PURE__ */ React2.createElement(Row, { label: "One choice" }, /* @__PURE__ */ React2.createElement(
    Radio,
    {
      label: "Delivery",
      defaultValue: "Daily",
      options: [...options("Immediately", "Daily"), { value: "weekly", label: "Weekly", disabled: true }]
    }
  )),
  Slider() {
    const [level, change] = useState(35);
    return /* @__PURE__ */ React2.createElement(Row, { label: "Continuous · stepped · disabled" }, /* @__PURE__ */ React2.createElement(Stack, null, /* @__PURE__ */ React2.createElement(Slider, { label: "Volume", value: level, onValueChange: change, formatValue: (v) => v + "%" }), /* @__PURE__ */ React2.createElement(Slider, { variant: "with-bounds", label: "Zoom", step: 5, value: level, onValueChange: change }), /* @__PURE__ */ React2.createElement(Slider, { label: "Locked", disabled: true, value: 65, onValueChange: change })));
  },
  SearchTrigger({ report }) {
    const [open, show] = useState(false);
    return /* @__PURE__ */ React2.createElement(Row, { label: "Frame · island · phone" }, ["frame", "island", "phone"].map((variant) => /* @__PURE__ */ React2.createElement(SearchTrigger, { key: variant, globalShortcut: false, variant, shortcut: /* @__PURE__ */ React2.createElement(Kbd, null, "Ctrl K"), onOpen: () => show(true) })), /* @__PURE__ */ React2.createElement(CommandPalette, { open, onOpenChange: show, shortcut: false, results: [
      { id: "notes", group: "pages", label: "Atlas notes", run: () => report("Atlas notes") }
    ] }));
  }
};

// src/display.tsx
import React3, { useState as useState2 } from "react";
import {
  KitStatusDot as StatusDot,
  KitStatusPill as StatusPill,
  KitTag as Tag,
  KitCount as Count,
  KitKbd as Kbd2,
  KitAvatar as Avatar,
  KitProgress as Progress,
  KitSkeleton as Skeleton,
  KitStatePanel as StatePanel,
  KitTable as Table,
  KitListRow as ListRow,
  KitSettingsRow as SettingsRow,
  KitNotificationFeed as NotificationFeed,
  KitSwitch as Switch2,
  KitButton as Button2,
  KitCheckbox as Checkbox2
} from "@timon/ui";
var display = {
  StatusDot: () => /* @__PURE__ */ React3.createElement(React3.Fragment, null, ["small", "micro"].map((size) => /* @__PURE__ */ React3.createElement(Row, { key: size, label: size }, states.map((state) => /* @__PURE__ */ React3.createElement(StatusDot, { key: state, state, size }))))),
  StatusPill: () => /* @__PURE__ */ React3.createElement(React3.Fragment, null, /* @__PURE__ */ React3.createElement(Row, { label: "Task states" }, states.map((state) => /* @__PURE__ */ React3.createElement(StatusPill, { key: state, state }))), /* @__PURE__ */ React3.createElement(Row, { label: "With details" }, /* @__PURE__ */ React3.createElement(StatusPill, { state: "working", detail: "2 of 5" }), /* @__PURE__ */ React3.createElement(StatusPill, { state: "blocked", detail: "Missing file" }))),
  Tag() {
    const [pressed, press] = useState2(false);
    const [removed, remove] = useState2(false);
    return /* @__PURE__ */ React3.createElement(React3.Fragment, null, /* @__PURE__ */ React3.createElement(Row, { label: "Categories" }, ["teal", "azure", "violet", "orchid", "rose", "sand"].map((family, i) => /* @__PURE__ */ React3.createElement(Tag, { key: family, family, label: ["Field", "Water", "Night", "Flora", "Trail", "Dunes"][i] }))), /* @__PURE__ */ React3.createElement(Row, { label: "Toggle · remove" }, /* @__PURE__ */ React3.createElement(Tag, { family: "teal", label: "Routes", variant: "clickable", pressed, onPressedChange: press }), removed ? /* @__PURE__ */ React3.createElement(Button2, { onClick: () => remove(false) }, "Undo") : /* @__PURE__ */ React3.createElement(Tag, { family: "sand", label: "Maps", variant: "removable", onRemove: () => remove(true) })));
  },
  Count: () => /* @__PURE__ */ React3.createElement(Row, { label: "Totals · attention · overflow" }, /* @__PURE__ */ React3.createElement(Count, { value: 0 }), /* @__PURE__ */ React3.createElement(Count, { value: 5 }), /* @__PURE__ */ React3.createElement(Count, { value: 12, variant: "attention" }), /* @__PURE__ */ React3.createElement(Count, { value: 104, variant: "badge" }), /* @__PURE__ */ React3.createElement(Count, { value: 1, variant: "dot" })),
  Kbd: () => /* @__PURE__ */ React3.createElement(Row, { label: "Shortcuts" }, /* @__PURE__ */ React3.createElement(Kbd2, null, "Ctrl K"), /* @__PURE__ */ React3.createElement(Kbd2, null, "Enter"), /* @__PURE__ */ React3.createElement(Kbd2, { sunken: true }, "Esc")),
  Avatar: () => /* @__PURE__ */ React3.createElement(Row, { label: "Regular · dense · image fallback" }, /* @__PURE__ */ React3.createElement(Avatar, { name: "Alex Chen", decorative: true }), " Alex Chen ", /* @__PURE__ */ React3.createElement(Avatar, { name: "Lee", size: "dense", decorative: true }), " Lee", /* @__PURE__ */ React3.createElement(Avatar, { variant: "image", name: "Sam Lake", decorative: true }), " Sam Lake"),
  Progress: () => /* @__PURE__ */ React3.createElement(Row, { label: "Progress · thresholds · unknown duration" }, /* @__PURE__ */ React3.createElement(Stack, null, /* @__PURE__ */ React3.createElement(Progress, { label: "Indexing", value: 42 }), /* @__PURE__ */ React3.createElement(Progress, { label: "Map layers", value: 64, variant: "beam" }), [35, 75, 96].map((value) => /* @__PURE__ */ React3.createElement(Progress, { key: value, label: "Usage", variant: "thresholds", value })), /* @__PURE__ */ React3.createElement(Progress, { label: "Connecting", variant: "indeterminate" }))),
  Skeleton: () => /* @__PURE__ */ React3.createElement(Row, { label: "After a short delay" }, /* @__PURE__ */ React3.createElement(Skeleton, { variant: "avatar" }), /* @__PURE__ */ React3.createElement(Skeleton, { variant: "pill" }), /* @__PURE__ */ React3.createElement(Skeleton, null), /* @__PURE__ */ React3.createElement(Skeleton, { variant: "block" })),
  StatePanel({ report }) {
    const [ready, set] = useState2(false);
    return /* @__PURE__ */ React3.createElement(React3.Fragment, null, /* @__PURE__ */ React3.createElement(Row, { label: "Empty" }, /* @__PURE__ */ React3.createElement(Stack, null, /* @__PURE__ */ React3.createElement(
      StatePanel,
      {
        variant: "empty",
        head,
        title: "No routes yet",
        description: "Your saved routes will appear here.",
        actionLabel: "Add a route",
        onAction: () => report("Route added")
      }
    ), /* @__PURE__ */ React3.createElement(StatePanel, { variant: "empty-compact", title: "No matches" }))), /* @__PURE__ */ React3.createElement(Row, { label: "Loading · retry" }, /* @__PURE__ */ React3.createElement(Stack, null, /* @__PURE__ */ React3.createElement(StatePanel, { variant: "loading", label: "Loading routes" }, /* @__PURE__ */ React3.createElement(Skeleton, null)), ready ? /* @__PURE__ */ React3.createElement(StatusPill, { state: "done" }) : /* @__PURE__ */ React3.createElement(
      StatePanel,
      {
        variant: "error",
        title: "Couldn’t load routes",
        description: "Check your connection and try again.",
        cause: "Offline",
        onRetry: () => set(true)
      }
    ))));
  },
  Table() {
    const [selected, set] = useState2(["Moss"]);
    const [sort, order] = useState2({ column: "name", direction: "ascending" });
    const rows = agents.map(({ name, state }) => ({ id: name, title: name, cells: {}, status: { column: "state", state } }));
    rows.sort((a, b) => a.title.localeCompare(b.title) * (sort?.direction === "ascending" ? 1 : -1));
    return /* @__PURE__ */ React3.createElement(Row, { label: "Sort by name and select rows" }, /* @__PURE__ */ React3.createElement(Stack, null, /* @__PURE__ */ React3.createElement(
      Table,
      {
        label: "Team",
        variant: "selectable",
        columns: [{ key: "name", label: "Name", sortable: true }, { key: "state", label: "Status" }],
        sort,
        onSort: order,
        rows,
        selected,
        onSelectionChange: set,
        checkbox: (props) => /* @__PURE__ */ React3.createElement(Checkbox2, { ...props, label: /* @__PURE__ */ React3.createElement("span", { className: "sr-only" }, props["aria-label"]) })
      }
    )));
  },
  ListRow() {
    const [chosen, set] = useState2(1);
    return /* @__PURE__ */ React3.createElement(Row, { label: "Unread · selected · read" }, /* @__PURE__ */ React3.createElement(Stack, null, agents.slice(0, 3).map(({ name, state }, i) => /* @__PURE__ */ React3.createElement(
      ListRow,
      {
        key: name,
        title: name,
        head: /* @__PURE__ */ React3.createElement(Avatar, { name }),
        subtitle: "Atlas · Field notes",
        time: "10:24",
        status: /* @__PURE__ */ React3.createElement(StatusDot, { state }),
        variant: chosen === i ? "selected" : i ? "default" : "unread",
        onClick: () => set(i)
      }
    ))));
  },
  SettingsRow() {
    const [on, set] = useState2(true);
    return /* @__PURE__ */ React3.createElement(Row, { label: "On · locked" }, /* @__PURE__ */ React3.createElement(Stack, null, [false, true].map((disabled) => /* @__PURE__ */ React3.createElement(
      SettingsRow,
      {
        key: String(disabled),
        variant: "switch",
        disabled,
        title: disabled ? "Team reports" : "Daily summary",
        description: disabled ? "Managed by your team" : "Show a summary each morning",
        control: (props) => /* @__PURE__ */ React3.createElement(Switch2, { ...props, checked: disabled || on, onCheckedChange: set })
      }
    ))));
  },
  NotificationFeed({ report }) {
    const [items, set] = useState2(agents.slice(0, 3).map(({ name }, i) => ({
      id: name,
      title: name,
      time: "10:24",
      detail: "Route updated",
      unread: i !== 2,
      head: /* @__PURE__ */ React3.createElement(Avatar, { name })
    })));
    const read = (id) => set(items.map((item) => item.id === id ? { ...item, unread: false } : item));
    return /* @__PURE__ */ React3.createElement(Row, { label: "Unread · read · empty" }, /* @__PURE__ */ React3.createElement(Stack, null, /* @__PURE__ */ React3.createElement(NotificationFeed, { items, onOpen: (id) => {
      read(id);
      report(id);
    }, onMarkRead: read }), /* @__PURE__ */ React3.createElement(Button2, { onClick: () => set([]) }, "Clear feed")));
  }
};

// src/overlays.tsx
import React4, { useState as useState3 } from "react";
import {
  KitDialog as Dialog,
  KitSheet as Sheet,
  KitDrawer as Drawer,
  KitPopover as Popover,
  KitMenu as Menu,
  KitContextMenu as ContextMenu,
  KitTooltip as Tooltip2,
  KitToast as Toast,
  KitCommandPalette as CommandPalette2,
  KitIsland as Island,
  KitTopBar as TopBar,
  KitVerticalNav as VerticalNav,
  KitNavItem as NavItem,
  KitTabs as Tabs,
  KitLogo as Logo,
  KitButton as Button3,
  KitIconButton as IconButton2,
  KitCount as Count2,
  KitInput as Input2,
  KitKbd as Kbd3,
  KitStatusDot as StatusDot2,
  KitIslandWorkspace as IslandWorkspace,
  KitHorizonScene as HorizonScene,
  KitAgentTab as AgentTab
} from "@timon/ui";
function menu(report) {
  return [{ items: [
    { label: "New note", icon: plus, onSelect: () => report("New note") },
    { label: "Favorite", icon: star, checked: true, onSelect: () => report("Favorite removed") },
    { label: "Share", disabledReason: "Private project" }
  ] }, { items: [{ label: "Remove", danger: true, onSelect: () => report("Removed from preview") }] }];
}
var routes = ["Home", "Notes", "Decisions"].map((label, index) => ({
  href: "#" + label,
  label,
  icon: [star, search, plus][index],
  active: index === 0,
  count: index === 2 ? /* @__PURE__ */ React4.createElement(Count2, { value: 2 }) : void 0,
  bottom: [1, 2, 3][index]
}));
var overlays = {
  Dialog({ report }) {
    const [mode, show] = useState3();
    return /* @__PURE__ */ React4.createElement(Row, { label: "Open a dialog" }, ["confirm", "alert", "creation", "form"].map((variant) => /* @__PURE__ */ React4.createElement(Button3, { key: variant, onClick: () => show(variant) }, variant)), /* @__PURE__ */ React4.createElement(
      Dialog,
      {
        title: mode === "alert" ? "Delete Atlas?" : "Save Atlas?",
        variant: mode,
        description: "This only affects the preview.",
        open: !!mode,
        onOpenChange: () => show(void 0),
        action: mode === "alert" ? "Delete" : "Save",
        onAction: () => {
          report("Confirmed");
          show(void 0);
        },
        scene: mode === "creation" && /* @__PURE__ */ React4.createElement(HorizonScene, { variant: "create", agents: [sable] })
      },
      (mode === "form" || mode === "creation") && /* @__PURE__ */ React4.createElement(Input2, { label: "Name", name: "name", required: true, defaultValue: "Atlas" })
    ));
  },
  Sheet() {
    const [mode, show] = useState3();
    return /* @__PURE__ */ React4.createElement(Row, { label: "Close and reopen to keep the draft" }, ["content", "tall", "over-keyboard"].map((variant) => /* @__PURE__ */ React4.createElement(Button3, { key: variant, onClick: () => show(variant) }, variant)), /* @__PURE__ */ React4.createElement(Sheet, { title: "Route", open: !!mode, variant: mode, onOpenChange: () => show(void 0) }, /* @__PURE__ */ React4.createElement(Input2, { label: "Destination", defaultValue: "Pine Lake" })));
  },
  Drawer() {
    const [mode, show] = useState3();
    return /* @__PURE__ */ React4.createElement(Row, { label: "Details · form" }, /* @__PURE__ */ React4.createElement(Button3, { onClick: () => show("non-modal") }, "View details"), /* @__PURE__ */ React4.createElement(Button3, { onClick: () => show("modal") }, "Edit route"), /* @__PURE__ */ React4.createElement(Drawer, { title: "Atlas", open: !!mode, variant: mode, onOpenChange: () => show(void 0) }, mode === "modal" ? /* @__PURE__ */ React4.createElement(Input2, { label: "Name", defaultValue: "Atlas" }) : /* @__PURE__ */ React4.createElement(StatusDot2, { state: "working" })));
  },
  Popover: () => /* @__PURE__ */ React4.createElement(Row, { label: "Anchored panel · sheet on a phone" }, /* @__PURE__ */ React4.createElement(Popover, { title: "Project", trigger: /* @__PURE__ */ React4.createElement(Button3, null, "View project") }, "Atlas · ", /* @__PURE__ */ React4.createElement(StatusDot2, { state: "done" }))),
  Menu: ({ report }) => /* @__PURE__ */ React4.createElement(Row, { label: "Checked · disabled · destructive" }, /* @__PURE__ */ React4.createElement(Menu, { title: "Actions", groups: menu(report), trigger: /* @__PURE__ */ React4.createElement(Button3, null, "Actions") })),
  ContextMenu: ({ report }) => /* @__PURE__ */ React4.createElement(Row, { label: "Right-click or hold the note, or use Actions" }, /* @__PURE__ */ React4.createElement(ContextMenu, { title: "Note", groups: menu(report), trigger: /* @__PURE__ */ React4.createElement(Button3, { onClick: () => report("Note selected") }, "Atlas.md") }), /* @__PURE__ */ React4.createElement(Menu, { title: "Actions", groups: menu(report), trigger: /* @__PURE__ */ React4.createElement(Button3, null, "Actions") })),
  Tooltip: ({ report }) => /* @__PURE__ */ React4.createElement(Row, { label: "Hover or focus" }, /* @__PURE__ */ React4.createElement(Tooltip2, { label: "Search", shortcut: /* @__PURE__ */ React4.createElement(Kbd3, null, "Ctrl K") }, /* @__PURE__ */ React4.createElement(IconButton2, { icon: search, "aria-label": "Search", onClick: () => report("Search") })), /* @__PURE__ */ React4.createElement(Tooltip2, { label: "New note" }, /* @__PURE__ */ React4.createElement(Button3, { onClick: () => report("Note added") }, "Add"))),
  Toast({ report }) {
    const [items, set] = useState3([]);
    return /* @__PURE__ */ React4.createElement(Row, { label: "Dismiss or undo" }, ["done", "to-check", "error", "neutral"].map((variant) => /* @__PURE__ */ React4.createElement(Button3, { key: variant, onClick: () => set([...items.filter((i) => i.id !== variant), {
      variant,
      id: variant,
      title: { done: "Note saved", "to-check": "Review the route", error: "Couldn’t save", neutral: "Note archived" }[variant],
      action: variant === "neutral" ? { label: "Undo", onClick: () => report("Restored") } : void 0
    }]) }, variant)), /* @__PURE__ */ React4.createElement(Toast, { items, onDismiss: (id) => set((current) => current.filter((i) => i.id !== id)) }));
  },
  CommandPalette({ report }) {
    const [open, show] = useState3(false);
    const [loading, wait] = useState3(false);
    return /* @__PURE__ */ React4.createElement(Row, { label: "Recent results · search · loading" }, /* @__PURE__ */ React4.createElement(Button3, { onClick: () => {
      wait(false);
      show(true);
    } }, "Find a page"), /* @__PURE__ */ React4.createElement(Button3, { onClick: () => {
      wait(true);
      show(true);
    } }, "Loading"), /* @__PURE__ */ React4.createElement(
      CommandPalette2,
      {
        open,
        onOpenChange: show,
        shortcut: false,
        loading,
        results: routes.map(({ label, icon }) => ({ label, icon, id: label, recent: true, group: "pages", run: () => report(label) }))
      }
    ));
  },
  Island: () => /* @__PURE__ */ React4.createElement(IslandWorkspace, null, /* @__PURE__ */ React4.createElement(Island, { title: "Routes", header: /* @__PURE__ */ React4.createElement(Count2, { value: 3 }) }, "Atlas"), /* @__PURE__ */ React4.createElement(Island, { title: "Field notes" }, /* @__PURE__ */ React4.createElement(StatusDot2, { state: "waiting" })), /* @__PURE__ */ React4.createElement(Island, { variant: "wide", title: "Team" }, head, " Sable")),
  TopBar: ({ report }) => /* @__PURE__ */ React4.createElement(Row, { label: "Basic · expert" }, /* @__PURE__ */ React4.createElement(Stack, null, [false, true].map((expert) => /* @__PURE__ */ React4.createElement(
    TopBar,
    {
      key: String(expert),
      expert,
      contentId: "example",
      homeHref: "#example",
      tabs: /* @__PURE__ */ React4.createElement(AgentTab, { agent: sable, selected: true, onClick: () => report("Sable") }),
      heads: head,
      notifications: /* @__PURE__ */ React4.createElement(Count2, { value: 2 }),
      menu: /* @__PURE__ */ React4.createElement(Button3, { onClick: () => report("Menu") }, "Menu"),
      search: /* @__PURE__ */ React4.createElement(Button3, { icon: search, onClick: () => report("Search") }, "Search")
    }
  )), /* @__PURE__ */ React4.createElement("div", { id: "example" }, "Atlas"))),
  VerticalNav({ report }) {
    const [open, show] = useState3(false);
    const groups = [routes.map((entry) => ({ ...entry, onClick: (event) => {
      event.preventDefault();
      report(entry.label);
      show(false);
    } }))];
    return /* @__PURE__ */ React4.createElement(Row, { label: "Pinned · rail · drawer · phone bar" }, /* @__PURE__ */ React4.createElement(VerticalNav, { groups }), /* @__PURE__ */ React4.createElement(VerticalNav, { groups, variant: "rail" }), /* @__PURE__ */ React4.createElement(Button3, { onClick: () => show(true) }, "Open drawer"), /* @__PURE__ */ React4.createElement(VerticalNav, { groups, variant: "drawer", open, onOpenChange: show }), /* @__PURE__ */ React4.createElement(VerticalNav, { groups, variant: "bottom-bar" }));
  },
  NavItem() {
    const [current, set] = useState3("Home");
    return /* @__PURE__ */ React4.createElement(Row, { label: "Active · count · rail" }, routes.map((entry) => /* @__PURE__ */ React4.createElement(NavItem, { key: entry.href, ...entry, active: current === entry.label, onClick: (e) => {
      e.preventDefault();
      set(entry.label);
    } })), /* @__PURE__ */ React4.createElement(NavItem, { ...routes[1], variant: "rail", onClick: (e) => {
      e.preventDefault();
      set("Notes");
    } }));
  },
  Tabs: () => /* @__PURE__ */ React4.createElement(Row, { label: "Switch views" }, /* @__PURE__ */ React4.createElement(Stack, null, /* @__PURE__ */ React4.createElement(Tabs, { label: "Project", tabs: views.map(({ label, value }, i) => ({
    label,
    value,
    count: i === 1 && /* @__PURE__ */ React4.createElement(Count2, { value: 3 }),
    disabledReason: i === 2 ? "No data" : void 0,
    content: i ? "Three tasks on the board" : "Route · Pine Lake"
  })) }))),
  Logo: () => /* @__PURE__ */ React4.createElement(React4.Fragment, null, ["mark", "full", "scene", "monochrome"].map((variant) => /* @__PURE__ */ React4.createElement(Row, { key: variant, label: variant }, /* @__PURE__ */ React4.createElement(Logo, { variant, href: "#gallery", onClick: (e) => e.preventDefault() }))))
};

// src/conversation.tsx
import React5, { useState as useState4 } from "react";
import {
  KitMessageBubble as MessageBubble,
  KitReplyQuote as ReplyQuote,
  KitToolCard as ToolCard,
  KitCodeBlock as CodeBlock,
  KitQueuedTurnsPanel as QueuedTurnsPanel,
  KitComposer as Composer,
  KitComposerContext as ComposerContext,
  KitContextRing as ContextRing,
  KitAskBox as AskBox,
  KitDecisionCard as DecisionCard,
  KitPermissionCard as PermissionCard,
  KitPlanCard as PlanCard,
  KitElicitationCard as ElicitationCard,
  KitButton as Button4,
  KitInput as Input3,
  KitSwitch as Switch3
} from "@timon/ui";
var sender = { name: sable.name, head, time: "10:24" };
var context = { project: "Atlas", branch: "lake-map", model: "Pebble", folder: "Atlas/Routes" };
var text = "Mark the quietest trail to Pine Lake.";
var turns = [{ id: "a", text }, { id: "b", text: "Add a distance scale." }];
var panel = (content, _anchor, close) => sheet(content, close);
var conversation = {
  MessageBubble: () => /* @__PURE__ */ React5.createElement(Row, { label: "Person · reply · thinking" }, /* @__PURE__ */ React5.createElement(Stack, null, /* @__PURE__ */ React5.createElement(MessageBubble, { variant: "person", name: "Alex", time: "10:23" }, text), /* @__PURE__ */ React5.createElement(MessageBubble, { variant: "tim", ...sender }, "The cedar trail is quiet in the morning."), /* @__PURE__ */ React5.createElement(MessageBubble, { variant: "tim-thinking", ...sender, streaming: true }, "Checking the elevation…"))),
  ReplyQuote: () => /* @__PURE__ */ React5.createElement(Row, { label: "Short · long" }, /* @__PURE__ */ React5.createElement(Stack, null, /* @__PURE__ */ React5.createElement(ReplyQuote, { author: "Alex" }, text), /* @__PURE__ */ React5.createElement(ReplyQuote, { author: "Sable" }, "The path turns east after the footbridge. ".repeat(14)))),
  ToolCard: () => /* @__PURE__ */ React5.createElement(Row, { label: "Expand a call or a stack" }, /* @__PURE__ */ React5.createElement(Stack, null, /* @__PURE__ */ React5.createElement(ToolCard, { name: "Read", argument: "Routes.md", variant: "running", progress: 38, output: "Cedar trail" }), /* @__PURE__ */ React5.createElement(ToolCard, { variant: "stack", tools: [
    { id: "1", name: "Search", variant: "done", duration: "2 s", output: "3 routes" },
    { id: "2", name: "Read", variant: "failed", output: "File unavailable" }
  ] }))),
  CodeBlock: () => /* @__PURE__ */ React5.createElement(Row, { label: "Inline command · numbered source" }, /* @__PURE__ */ React5.createElement(Stack, null, /* @__PURE__ */ React5.createElement(CodeBlock, { variant: "short", code: "git status" }), /* @__PURE__ */ React5.createElement(CodeBlock, { language: "TypeScript", variant: "with-line-numbers", code: 'const lake = "Pine";\nconst route = { lake, distance: 23 };' }))),
  QueuedTurnsPanel() {
    const [queue, set] = useState4(turns);
    const [draft, edit] = useState4("");
    return /* @__PURE__ */ React5.createElement(Row, { label: "Edit · remove · empty" }, /* @__PURE__ */ React5.createElement(Stack, null, /* @__PURE__ */ React5.createElement(
      QueuedTurnsPanel,
      {
        turns: queue,
        onEdit: (turn) => {
          edit(turn.text);
          set(queue.filter((t2) => t2 !== turn));
        },
        onRemove: (turn) => set(queue.filter((t2) => t2 !== turn))
      }
    ), /* @__PURE__ */ React5.createElement(Input3, { label: "Draft", value: draft, onChange: (event) => edit(event.target.value) })));
  },
  Composer({ report }) {
    const [draft, edit] = useState4(text);
    const [working, set] = useState4(false);
    const [queue, enqueue] = useState4([]);
    const [dictating, dictate] = useState4(false);
    return /* @__PURE__ */ React5.createElement(Row, { label: "Send · queue · stop" }, /* @__PURE__ */ React5.createElement(Stack, null, /* @__PURE__ */ React5.createElement(
      Composer,
      {
        ...context,
        name: "Sable",
        value: draft,
        onChange: edit,
        working,
        onSend: (value) => {
          report(value);
          set(true);
          edit("");
        },
        onStop: () => set(false),
        onQueue: (value) => {
          enqueue([...queue, { id: String(queue.length), text: value }]);
          edit("");
        },
        queue: /* @__PURE__ */ React5.createElement(
          QueuedTurnsPanel,
          {
            turns: queue,
            onEdit: (turn) => {
              edit(turn.text);
              enqueue(queue.filter((t2) => t2 !== turn));
            },
            onRemove: (turn) => enqueue(queue.filter((t2) => t2 !== turn))
          }
        ),
        mascot: head,
        onAttach: () => report("Route.md"),
        onDictate: () => dictate(!dictating),
        dictating,
        onModel: () => report(context.model),
        onContext: () => report(context.branch),
        phoneContext: /* @__PURE__ */ React5.createElement(ComposerContext, { ...context, onCopy: report, renderSheet: sheet, onChangeContext: () => report(context.project) }),
        ring: /* @__PURE__ */ React5.createElement(ContextRing, { used: 12e3, limit: 64e3, renderPanel: panel })
      }
    )));
  },
  ComposerContext: ({ report }) => /* @__PURE__ */ React5.createElement(Row, { label: "Swipe or open details" }, /* @__PURE__ */ React5.createElement(ComposerContext, { ...context, showHint: true, renderSheet: sheet, onCopy: report, onChangeContext: () => report("Atlas") })),
  ContextRing: () => /* @__PURE__ */ React5.createElement(Row, { label: "Normal · high · compacting · unknown" }, [15, 44, 84, null].map((value) => /* @__PURE__ */ React5.createElement(
    ContextRing,
    {
      key: String(value),
      used: (value ?? 10) * 1e3,
      limit: value ? 1e5 : null,
      compacting: value === 84,
      model: "Pebble",
      renderPanel: panel
    }
  ))),
  AskBox({ phone, report }) {
    const recipients = agents.map(({ name }) => ({ id: name, name }));
    const [recipient, choose] = useState4(recipients[0]);
    const [open, show] = useState4(false);
    const [draft, edit] = useState4(text);
    return /* @__PURE__ */ React5.createElement(Row, { label: "Choose a recipient · ask or inform" }, /* @__PURE__ */ React5.createElement(Button4, { onClick: () => show(true) }, "Write to a TIM"), /* @__PURE__ */ React5.createElement(
      AskBox,
      {
        open,
        onOpenChange: show,
        shortcut: () => false,
        variant: phone ? "phone" : "desktop",
        recipients,
        recipient,
        onRecipient: choose,
        value: draft,
        onChange: edit,
        page: "Atlas",
        onSubmit: (intent) => {
          report(intent + " · " + recipient.name);
          show(false);
        },
        onOpenConversation: () => show(false)
      }
    ));
  },
  DecisionCard() {
    const [answer, set] = useState4("");
    return /* @__PURE__ */ React5.createElement(Row, { label: "Question · answered · expired" }, /* @__PURE__ */ React5.createElement(Stack, null, answer ? /* @__PURE__ */ React5.createElement(DecisionCard, { ...sender, variant: "answered", answer }) : /* @__PURE__ */ React5.createElement(DecisionCard, { ...sender, question: "Add a contour layer?", primary: "Add layer", secondary: "Skip", onAnswer: set }), /* @__PURE__ */ React5.createElement(DecisionCard, { ...sender, variant: "expired" })));
  },
  PermissionCard() {
    const [answer, set] = useState4("");
    return /* @__PURE__ */ React5.createElement(Row, { label: "Pending · answered · expired" }, /* @__PURE__ */ React5.createElement(Stack, null, answer ? /* @__PURE__ */ React5.createElement(PermissionCard, { ...sender, variant: "answered", answer }) : /* @__PURE__ */ React5.createElement(
      PermissionCard,
      {
        ...sender,
        command: "git status",
        seconds: 42,
        effect: "Preview only. No command runs.",
        onDecide: (yes) => set(yes ? "Allowed" : "Denied")
      }
    ), /* @__PURE__ */ React5.createElement(PermissionCard, { ...sender, variant: "expired", at: "10:25" })));
  },
  PlanCard() {
    const [done, set] = useState4(false);
    const [review, change] = useState4(true);
    return /* @__PURE__ */ React5.createElement(Row, { label: "Edit the plan · launch" }, /* @__PURE__ */ React5.createElement(Stack, null, done ? /* @__PURE__ */ React5.createElement(PlanCard, { ...sender, variant: "answered", answer: "Started" }) : /* @__PURE__ */ React5.createElement(PlanCard, { ...sender, title: "Publish the trail map", groups: [{ title: "Map", steps: [
      { title: "Check the route", name: "Sable" },
      { title: "Label the lake", name: "Indigo" }
    ] }], settings: /* @__PURE__ */ React5.createElement(Switch3, { label: "Review first", checked: review, onCheckedChange: change }), onLaunch: () => set(true) })));
  },
  ElicitationCard() {
    const [selected, choose] = useState4("");
    const [answer, set] = useState4("");
    return /* @__PURE__ */ React5.createElement(Row, { label: "Options · form · answer" }, /* @__PURE__ */ React5.createElement(Stack, null, answer ? /* @__PURE__ */ React5.createElement(ElicitationCard, { ...sender, variant: "answered", answer }) : /* @__PURE__ */ React5.createElement(React5.Fragment, null, /* @__PURE__ */ React5.createElement(
      ElicitationCard,
      {
        ...sender,
        title: "Map format",
        variant: "options",
        options: options("SVG", "PNG"),
        selected,
        onSelect: choose,
        onSubmit: () => set(selected)
      }
    ), /* @__PURE__ */ React5.createElement(ElicitationCard, { ...sender, title: "Save a copy", variant: "form", onSubmit: (data) => set(String(data.get("file"))) }, /* @__PURE__ */ React5.createElement(Input3, { name: "file", label: "File name", required: true, defaultValue: "Trail.svg" })))));
  }
};

// src/product.tsx
import React6, { useState as useState5 } from "react";
import {
  KitAgentHead as AgentHead,
  KitAgentTab as AgentTab2,
  KitAgentWheel as AgentWheel,
  KitHomeAgents as HomeAgents,
  KitWorkspaceDetails as WorkspaceDetails,
  KitKanbanColumn as KanbanColumn,
  KitKanbanCard as KanbanCard,
  KitQuotaRings as QuotaRings,
  KitQuotaPanel as QuotaPanel,
  KitHorizonScene as HorizonScene2,
  KitScenePlaque as ScenePlaque,
  KitBrainPage as BrainPage,
  KitAgentTabList as AgentTabList,
  KitButton as Button5,
  KitCount as Count3,
  KitStatusDot as StatusDot3,
  KitSheet as Sheet2,
  KitDecisionCard as DecisionCard2,
  KitSwitch as Switch4,
  KitTag as Tag2,
  KitDrawer as Drawer2
} from "@timon/ui";
var providers = [
  {
    name: "Birch",
    mark: star,
    fiveHours: { used: 32 },
    sevenDays: { used: 74 },
    history: [25, 16, 44, null, 46, 60, 74].map((used, i) => ({ day: "Day " + (i + 1), used }))
  },
  { name: "Lime", mark: plus, fiveHours: { used: 94 }, sevenDays: { used: 100, reset: "14:30" } },
  { name: "Coral", mark: "C", fiveHours: { used: null } }
];
var task = { title: "Trace the cedar trail", agent: sable, duration: "3 min" };
var kind = /* @__PURE__ */ React6.createElement(Tag2, { family: "teal", label: "Map" });
var details = {
  rest: void 0,
  working: "Reading Routes.md",
  dependency: "The survey",
  permission: "git status",
  interrupted: "The session closed",
  blocked: "Missing contour file",
  scheduled: "14:30"
};
var notes = ["Atlas", "Cedar", "Lake", "Trail", "Ridge", "Camp", "Forest", "Sky", "Cloud", "Harbor"].map((title, i, all) => ({
  title,
  folder: i % 2 ? "Routes" : "Places",
  path: title + ".md",
  body: "Field notes · " + title,
  links: [all[(i + 1) % all.length] + ".md", "Atlas.md"]
}));
var allNames = agents.map((agent) => agent.name).join(" · ");
var face = /* @__PURE__ */ React6.createElement("svg", { viewBox: "0 0 40 40", width: "100%", "aria-hidden": "true" }, /* @__PURE__ */ React6.createElement("rect", { x: "2", y: "6", width: "36", height: "28", rx: "13", fill: "var(--kit-primary)" }), /* @__PURE__ */ React6.createElement("path", { d: "M14 18v5m12-5v5", stroke: "var(--kit-primary-foreground)", strokeWidth: "4", strokeLinecap: "round" }));
var product = {
  AgentHead: () => /* @__PURE__ */ React6.createElement(React6.Fragment, null, /* @__PURE__ */ React6.createElement(Row, { label: "Initials" }, agents.map((agent, i) => /* @__PURE__ */ React6.createElement(AgentHead, { key: agent.name, ...agent, "aria-label": agent.name, size: [24, 32, 40, 48, 64][i] }))), /* @__PURE__ */ React6.createElement(Row, { label: "Mascot · flat fallback" }, [32, 64, 128].map((size) => /* @__PURE__ */ React6.createElement(AgentHead, { key: size, name: "Indigo", variant: "mascot", size, flat: face })))),
  AgentTab({ report }) {
    const [chosen, choose] = useState5("Sable");
    return /* @__PURE__ */ React6.createElement(React6.Fragment, null, /* @__PURE__ */ React6.createElement(Row, { label: "Select a TIM" }, /* @__PURE__ */ React6.createElement(Stack, null, /* @__PURE__ */ React6.createElement(
      AgentTabList,
      {
        "aria-label": "Team",
        onShowAll: () => report(allNames),
        tabs: agents.map((agent) => ({ agent, selected: chosen === agent.name, onClick: () => choose(agent.name) }))
      }
    ))), /* @__PURE__ */ React6.createElement(Row, { label: "Layouts" }, ["stacked", "two-rows", "state-dots", "team"].map((variant) => /* @__PURE__ */ React6.createElement(
      AgentTab2,
      {
        key: variant,
        variant,
        group: agents,
        agent: sable,
        duration: "3 min",
        waiting: 2,
        selected: variant === "team",
        onClick: () => report(variant)
      }
    ))));
  },
  AgentWheel({ report }) {
    const [left, change] = useState5(false);
    const [chosen, choose] = useState5(sable.name);
    return /* @__PURE__ */ React6.createElement(Row, { label: "Open the wheel in the bottom corner" }, /* @__PURE__ */ React6.createElement(Switch4, { label: "Left hand", checked: left, onCheckedChange: change }), /* @__PURE__ */ React6.createElement(
      AgentWheel,
      {
        agents,
        chosen,
        variant: left ? "left-handed" : "right-handed",
        onChoose: (agent) => {
          choose(agent.name);
          report(agent.name);
        },
        onShowAll: () => report(allNames)
      }
    ), chosen);
  },
  HomeAgents({ report }) {
    const [answer, set] = useState5("");
    return /* @__PURE__ */ React6.createElement(Row, { label: "Waiting for you · team" }, /* @__PURE__ */ React6.createElement(Stack, null, /* @__PURE__ */ React6.createElement(
      HomeAgents,
      {
        agents: [...agents, { name: "Mint", state: "idle" }],
        onChoose: (a) => report(a.name),
        onShowAll: () => report(allNames + " · Mint"),
        waitingCards: !answer && /* @__PURE__ */ React6.createElement(DecisionCard2, { name: "Indigo", question: "Trace the lake shore?", primary: "Trace", secondary: "Skip", onAnswer: set })
      }
    )));
  },
  WorkspaceDetails({ phone, report }) {
    const [state, set] = useState5();
    const close = () => set(void 0);
    const details2 = /* @__PURE__ */ React6.createElement(
      WorkspaceDetails,
      {
        variant: phone ? "sheet" : "drawer",
        onClose: close,
        task: state === "running" ? { ...task, state, step: 2, total: 4 } : state === "done" ? { ...task, state, completedAt: "10:24" } : state === "blocked" ? { ...task, state, cause: "No route", resolution: /* @__PURE__ */ React6.createElement(Button5, { onClick: () => set("running") }, "Retry") } : null,
        members: [{ agent: agents[1], task: "Check the route", duration: "2 min", onOpen: () => report("Indigo") }],
        files: [{ path: "Trail.svg", added: 12, removed: 3, onPreview: () => report("Trail.svg") }]
      }
    );
    return /* @__PURE__ */ React6.createElement(Row, { label: "Inspect a task" }, ["running", "blocked", "done", "empty"].map((status) => /* @__PURE__ */ React6.createElement(Button5, { key: status, onClick: () => set(status) }, status)), state && (phone ? /* @__PURE__ */ React6.createElement(Sheet2, { open: true, title: "Atlas", onOpenChange: close }, details2) : /* @__PURE__ */ React6.createElement(Drawer2, { open: true, title: "Atlas", onOpenChange: close }, details2)));
  },
  KanbanColumn({ phone }) {
    const [target, set] = useState5(false);
    return /* @__PURE__ */ React6.createElement(Row, { label: "Filled · empty · drop target" }, /* @__PURE__ */ React6.createElement(Stack, null, /* @__PURE__ */ React6.createElement(Switch4, { label: "Highlight drop target", checked: target, onCheckedChange: set }), /* @__PURE__ */ React6.createElement(
      KanbanColumn,
      {
        name: "Atlas",
        dot: /* @__PURE__ */ React6.createElement(StatusDot3, { state: "working" }),
        count: (value) => /* @__PURE__ */ React6.createElement(Count3, { value }),
        dropTarget: target,
        variant: phone ? "phone" : "default"
      },
      /* @__PURE__ */ React6.createElement(KanbanCard, { ...task, kind, state: "working" })
    ), /* @__PURE__ */ React6.createElement(KanbanColumn, { name: "Camp", dot: /* @__PURE__ */ React6.createElement(StatusDot3, { state: "idle" }), count: (value) => /* @__PURE__ */ React6.createElement(Count3, { value }), empty: "No tasks" })));
  },
  KanbanCard: ({ report }) => /* @__PURE__ */ React6.createElement(Row, { label: "Task states" }, /* @__PURE__ */ React6.createElement(Stack, null, Object.entries(details).map(([state, detail]) => /* @__PURE__ */ React6.createElement(
    KanbanCard,
    {
      key: state,
      ...task,
      state,
      kind,
      detail,
      actions: { graph: () => report("Graph"), open: () => report("Atlas"), stop: () => report("Stopped") }
    }
  )))),
  QuotaRings({ phone }) {
    const [open, show] = useState5(false);
    return /* @__PURE__ */ React6.createElement(Row, { label: "Spaced · overlapping · details" }, ["spaced", "overlapped"].map((variant) => /* @__PURE__ */ React6.createElement(QuotaRings, { key: variant, providers, variant, onClick: () => show(true) })), open && (phone ? /* @__PURE__ */ React6.createElement(Sheet2, { open: true, title: "Atlas", onOpenChange: show }, /* @__PURE__ */ React6.createElement(QuotaPanel, { providers, variant: "sheet" })) : /* @__PURE__ */ React6.createElement(QuotaPanel, { providers, onClose: () => show(false) })));
  },
  QuotaPanel: ({ phone }) => /* @__PURE__ */ React6.createElement(Row, { label: "Measured · exhausted · unavailable" }, /* @__PURE__ */ React6.createElement(Stack, null, /* @__PURE__ */ React6.createElement(QuotaPanel, { providers, variant: phone ? "narrow-tile" : "wide-tile" }))),
  HorizonScene: ({ report }) => /* @__PURE__ */ React6.createElement(React6.Fragment, null, ["home", "cockpit", "create", "flat"].map((variant) => /* @__PURE__ */ React6.createElement(
    HorizonScene2,
    {
      key: variant,
      variant,
      agents,
      dawn: variant === "home",
      greeting: { hour: 9, name: "Alex" },
      onChoose: (agent) => report(agent.name),
      onShowAll: () => report(allNames)
    },
    variant === "cockpit" && /* @__PURE__ */ React6.createElement(ScenePlaque, { variant: "figure", figure: 12 }, "Tasks")
  ))),
  ScenePlaque: () => /* @__PURE__ */ React6.createElement(Row, { label: "Name · status · figure" }, /* @__PURE__ */ React6.createElement(ScenePlaque, null, "Sable"), /* @__PURE__ */ React6.createElement(ScenePlaque, { state: "Working" }, "Moss"), /* @__PURE__ */ React6.createElement(ScenePlaque, { variant: "figure", figure: 28 }, "Notes")),
  BrainPage({ report }) {
    const [empty, clear] = useState5(false);
    const [reviewed, review] = useState5(false);
    return /* @__PURE__ */ React6.createElement(Row, { label: "Memory · seven graph styles · dreams" }, /* @__PURE__ */ React6.createElement(Stack, null, /* @__PURE__ */ React6.createElement(Switch4, { label: "Empty vault", checked: empty, onCheckedChange: clear }), /* @__PURE__ */ React6.createElement(
      BrainPage,
      {
        now: 1e5,
        notes: empty ? [] : notes,
        rules: empty ? [] : [{ id: "a", scope: "project", type: "preference", sentence: "Use kilometers on the map.", date: "May 8" }],
        dreams: empty || reviewed ? [] : [{ id: "b", kind: "link", title: "Connect the trail to the lake", sources: ["Trail.md", "Lake.md"] }],
        onDecision: (_, action) => {
          review(true);
          report(action);
        },
        onOpenNote: (note) => report(note.title),
        renderSheet: ({ title, children, onClose }) => /* @__PURE__ */ React6.createElement(Sheet2, { title, open: true, onOpenChange: onClose }, children)
      }
    )));
  }
};

// src/client.tsx
var families = { actions, display, overlays, conversation, product };
var catalog = Object.entries(families).flatMap(([family, group]) => Object.entries(group).map(([name, Demo]) => ({ family, name, Demo })));
var arrow = (forward) => /* @__PURE__ */ React7.createElement(Icon, { path: forward ? "m9 6 6 6-6 6" : "m15 6-6 6 6 6" });
var row = { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" };
var address = (name, theme) => "?" + new URLSearchParams({ component: name, theme });
function Gallery() {
  const [asked] = useState6(() => new URLSearchParams(window.location.search));
  const [theme, setTheme] = useState6(asked.get("theme") === "light" ? "light" : "dark");
  const [width, setWidth] = useState6("wide");
  const [index, setIndex] = useState6(() => Math.max(0, catalog.findIndex((entry) => entry.name === asked.get("component"))));
  const [revision, reset] = useState6(0);
  const [query, setQuery] = useState6("");
  const [message, report] = useState6("");
  const [menu2, setMenu] = useState6(false);
  const [small, setSmall] = useState6(() => window.innerWidth < 760);
  const content = React7.useRef(null);
  const { family, name, Demo } = catalog[index];
  const framed = !small && width === "phone";
  const compact = small;
  React7.useEffect(() => {
    window.history.replaceState(window.history.state, "", address(name, theme));
  }, [name, theme]);
  React7.useEffect(() => {
    const update = () => setSmall(window.innerWidth < 760);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  React7.useLayoutEffect(() => {
    const before = document.body.getAttribute("data-kit-theme");
    document.body.setAttribute("data-kit-theme", theme);
    return () => {
      if (before === null) document.body.removeAttribute("data-kit-theme");
      else document.body.setAttribute("data-kit-theme", before);
    };
  }, [theme]);
  function select(next) {
    setIndex((next + catalog.length) % catalog.length);
    setMenu(false);
    report("");
    content.current?.scrollTo?.(0, 0);
  }
  const matches = catalog.filter((entry) => ("Kit" + entry.name).toLowerCase().includes(query.trim().toLowerCase()));
  const navigation = /* @__PURE__ */ React7.createElement("div", { style: { display: "flex", flexDirection: "column", minHeight: 0, gap: 12 } }, /* @__PURE__ */ React7.createElement(
    Input4,
    {
      type: "search",
      label: /* @__PURE__ */ React7.createElement("span", { className: "sr-only" }, t("find")),
      placeholder: t("find"),
      icon: search,
      value: query,
      onChange: (event) => setQuery(event.target.value),
      onKeyDown: (event) => {
        if (event.key === "Enter" && matches.length) select(catalog.indexOf(matches[0]));
      }
    }
  ), /* @__PURE__ */ React7.createElement("nav", { "aria-label": t("choose"), style: { overflowY: "auto", padding: 4 } }, !matches.length && /* @__PURE__ */ React7.createElement(StatePanel2, { variant: "empty-compact", title: t("empty") }), Object.keys(families).map((key) => {
    const items = matches.filter((entry) => entry.family === key);
    return items.length > 0 && /* @__PURE__ */ React7.createElement("section", { key, style: { marginBottom: 20 } }, /* @__PURE__ */ React7.createElement("h2", { style: { ...row, padding: "8px 12px", fontWeight: 600, fontSize: 13, color: "var(--kit-muted-foreground)" } }, t(key), " ", /* @__PURE__ */ React7.createElement(Count4, { value: items.length })), items.map((item) => /* @__PURE__ */ React7.createElement(
      Button6,
      {
        key: item.name,
        variant: item.name === name ? "secondary" : "ghost",
        "aria-current": item.name === name ? "page" : void 0,
        style: { width: "100%", justifyContent: "start", fontWeight: item.name === name ? 650 : 450 },
        onClick: () => select(catalog.indexOf(item))
      },
      item.name
    )));
  })));
  const toggle = (label, values, value, change) => /* @__PURE__ */ React7.createElement(
    PillTabs2,
    {
      size: "sm",
      "aria-label": t(label),
      options: values.map((key) => ({ value: key, label: t(key) })),
      value,
      onValueChange: change
    }
  );
  return /* @__PURE__ */ React7.createElement("main", { "data-kit-theme": theme, style: {
    height: "100%",
    maxHeight: "100dvh",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: 16,
    padding: compact ? 12 : 24,
    background: "var(--kit-chrome)",
    color: "var(--kit-foreground)"
  } }, /* @__PURE__ */ React7.createElement("header", { style: { ...row, justifyContent: "space-between" } }, compact ? /* @__PURE__ */ React7.createElement(Button6, { onClick: () => setMenu(true), icon: /* @__PURE__ */ React7.createElement(Icon, { path: "M4 6h16M4 12h16M4 18h16" }) }, t("choose")) : /* @__PURE__ */ React7.createElement("div", { style: row }, /* @__PURE__ */ React7.createElement(Logo2, { variant: "full", href: "#gallery", onClick: (e) => {
    e.preventDefault();
    select(0);
  } }), /* @__PURE__ */ React7.createElement("strong", null, t("gallery")), /* @__PURE__ */ React7.createElement("span", { style: { fontSize: 13, color: "var(--kit-muted-foreground)" } }, t("count", { count: catalog.length }))), /* @__PURE__ */ React7.createElement("div", { style: row }, toggle("theme", ["dark", "light"], theme, setTheme), !small && toggle("width", ["wide", "phone"], width, setWidth))), /* @__PURE__ */ React7.createElement("div", { style: { display: "grid", minHeight: 0, flex: 1, gap: 24, gridTemplateColumns: compact ? "minmax(0,1fr)" : "252px minmax(0,1fr)" } }, compact ? /* @__PURE__ */ React7.createElement(Sheet3, { title: t("choose"), open: menu2, onOpenChange: setMenu, variant: "tall" }, navigation) : navigation, /* @__PURE__ */ React7.createElement("div", { ref: content, style: { overflow: "hidden auto", minWidth: 0, padding: "4px 4px 48px" } }, framed ? /* @__PURE__ */ React7.createElement("div", { style: {
    width: 390,
    height: "100%",
    minHeight: 640,
    margin: "0 auto",
    padding: 12,
    boxSizing: "content-box",
    borderRadius: "var(--kit-radius-island)",
    background: "var(--kit-surface-1)"
  } }, /* @__PURE__ */ React7.createElement(
    "iframe",
    {
      key: name + theme,
      title: t("phone"),
      src: address(name, theme),
      style: { display: "block", width: "100%", height: "100%", border: 0, borderRadius: "var(--kit-radius-card)" }
    }
  )) : /* @__PURE__ */ React7.createElement("div", { style: { maxWidth: 1040, margin: "0 auto", display: "grid", gap: 12 } }, /* @__PURE__ */ React7.createElement("div", { style: { ...row, justifyContent: "space-between" } }, /* @__PURE__ */ React7.createElement("span", { style: { color: "var(--kit-primary-text)", fontWeight: 600, fontSize: 14 } }, t(family)), /* @__PURE__ */ React7.createElement("div", { style: row }, /* @__PURE__ */ React7.createElement(IconButton3, { "aria-label": t("prev"), icon: arrow(false), onClick: () => select(index - 1) }), /* @__PURE__ */ React7.createElement("span", { style: { fontVariantNumeric: "tabular-nums", fontSize: 14 } }, index + 1, " / ", catalog.length), /* @__PURE__ */ React7.createElement(IconButton3, { "aria-label": t("next"), icon: arrow(true), onClick: () => select(index + 1) }))), /* @__PURE__ */ React7.createElement("div", { style: { ...row, justifyContent: "space-between", marginBottom: 12 } }, /* @__PURE__ */ React7.createElement("div", null, /* @__PURE__ */ React7.createElement("h1", { style: { fontSize: compact ? 24 : 34, letterSpacing: "-0.035em", fontWeight: 650 } }, name), /* @__PURE__ */ React7.createElement("span", { style: { color: "var(--kit-muted-foreground)", fontSize: 14 } }, "@timon/ui · Kit", name)), /* @__PURE__ */ React7.createElement(Button6, { size: "sm", onClick: () => {
    reset(revision + 1);
    report("");
  } }, t("reset"))), /* @__PURE__ */ React7.createElement(Demo, { key: name + revision, phone: compact, report }), /* @__PURE__ */ React7.createElement("output", { "aria-live": "polite", style: { color: "var(--kit-primary-text)" } }, message)))));
}
function apply(ctx) {
  return ctx.slots.register({ slot: "page", key: "/ui-gallery" }, Gallery);
}
export {
  Gallery,
  apply
};
