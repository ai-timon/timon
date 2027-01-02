# Component library

The 64 components of the Timon UI charter. Reuse these before building a control.
Plugins import them from `@timon/ui` with a `Kit` prefix (API 43). Unprefixed
plugin primitives keep their original behavior. Screens move over one at a time.

Looking for the right one? [Which component for which
need](../../../../public-docs/docs/plugins/components.md) is the guide for
agents and people; `examples/plugin-ui-gallery` shows each of them. A change to
a component's props or a new component updates both. This file is about building
the library itself.

`actions/button.tsx` and its test are the example to copy. `kit.test.ts` checks
most of what follows on every file here.

## Who builds what

A sheet (`components/<Name>.md` in the charter's kit) belongs to one family, and
a family to one folder. Need a component of another family that is not there yet?
Take it as a slot (`head: ReactNode`, `status: ReactNode`): do not build it here,
do not draw a stand-in.

| Folder | Family | Sheets |
|---|---|---|
| `actions/` | Actions and input | Button, IconButton, Input, Textarea, Select, PillTabs, Switch, Checkbox, Radio, Slider, SearchTrigger |
| `display/` | Display and states | StatusDot, StatusPill, Tag, Count, Kbd, Avatar, Progress, Skeleton, StatePanel, Table, ListRow, SettingsRow, NotificationFeed |
| `overlays/` | Overlays and navigation | Dialog, Sheet, Drawer, Popover, Menu, ContextMenu, Tooltip, Toast, CommandPalette, Island, TopBar, VerticalNav, NavItem, Tabs, Logo |
| `conversation/` | Conversation and decision cards | MessageBubble, ReplyQuote, ToolCard, CodeBlock, QueuedTurnsPanel, Composer, ComposerContext, ContextRing, AskBox, DecisionCard, PermissionCard, PlanCard, ElicitationCard |
| `product/` | Agents, Kanban, quotas, home | AgentHead, AgentTab, AgentWheel, HomeAgents, WorkspaceDetails, KanbanColumn, KanbanCard, QuotaRings, QuotaPanel, HorizonScene, ScenePlaque, BrainPage |

## Components added since

A screen that moves to the library may need what no sheet covers. Reuse or
extend first; a new component goes in `KIT_ADDITIONS` (`sheets.ts`), follows
every rule here and waits for the maintainer's approval. Until then it stays
out of `@timon/ui`, whose exports are promises to plugins.

| Folder | Family | Components |
|---|---|---|
| `settings/` | Settings windows | SettingsNav, PageHeader, AnchorNav, ScrollFade, SettingsSection, Disclosure, NumberField, Stepper, ColorPicker, ChoiceGrid, InlineConfirm, SaveBar |
| `tracking/` | Work over time | Calendar, ProgressRing |

| Need | Use | Give it |
|---|---|---|
| Pick a day or a period, and see which days had something | `Calendar` | `aria-label`, `value` (`{ from, to }` in `YYYY-MM-DD`, or `null`), `onValueChange`, `activeDays` and `activeLabel` for the dots, `max` for the last day, `onMonthChange` to load the days of the month on screen |
| How far something has come, where a `Progress` bar does not fit | `ProgressRing`, as the `head` of a `ListRow` for example | `label`, `value`, `max`, `valueText` |

`Calendar` draws the month only. Put it in a `Popover`, in a `Sheet` on a phone,
with `Button size="sm"` above it for shortcuts ("Yesterday"): the month follows
a `value` set from outside. A row hides its `head` from screen readers, so write
the progress in its `subtitle` too.

`SettingsSection` draws the only line of the library, between two rows of one
group. `ui-style-rules.test.ts` allows it there and nowhere else.

## Close calls

The close calls: `PillTabs` changes how one view is shown, so it is an input;
`Tabs` goes to another view, so it is navigation. `SearchTrigger` is a button;
the `CommandPalette` it opens is an overlay. `NotificationFeed` is a list of
`ListRow`. `AskBox` is a small composer.

A card that waits for an answer (`DecisionCard`, `PermissionCard`, `PlanCard`,
`ElicitationCard`) sits above the composer, stuck with it, and never scrolls
with the conversation: it is passed to `Composer` as `waiting`, and `Composer`
is `sticky` at the bottom of the scrolling area. Once answered it belongs to
the conversation.

## Files

- One sheet, one file, in kebab case: `StatusPill` is `display/status-pill.tsx`
  and exports `StatusPill` and `StatusPillProps`. Its test sits next to it,
  `status-pill.test.ts`. Add one line to the family's `index.ts`.
- A part too big for the file is named after it: `composer-toolbar.tsx`.
- Work inside your family's folder. The files at the root are shared: say so
  before you change one.
- Import a component from its file or its family (`../actions`), never from
  `@/components/ui/` or `@/lib/utils`. Radix, Lucide and the app's logic
  (`@/lib/…`) are fine. No new dependency.

## Tokens

They live in `styles/kit.css`, all named `--kit-*`, with the charter's names and
values: the sheet's `--surface-1` is `--kit-surface-1`. The app layout loads
the tokens for plugins and portals. An isolated preview needs that file too.

A utility is the token's name without its dashes.

| The sheet says | Write |
|---|---|
| `--surface-1`, `--muted-foreground`, `--primary` at 20 % | `bg-kit-surface-1`, `text-kit-muted-foreground`, `bg-kit-primary/20` |
| `--text-ui`, then weight 600 | `text-kit-ui font-semibold` (size, line, weight and tracking in one class) |
| `--radius-card`, `--shadow-2` | `rounded-kit-card`, `shadow-kit-2` |
| `--control-height`, `--card-padding`, `--dialog-width` | `h-kit-control-height`, `p-kit-card-padding`, `w-kit-dialog-width` |
| `--space-2` `4` `6` `8` `10` `12` `16` `20` `24` `32` `48` `64` | Tailwind's `0.5` `1` `1.5` `2` `2.5` `3` `4` `5` `6` `8` `12` `16`, and no other step |
| `--duration-fast`, `--ease-out` | `duration-kit-fast`, `ease-kit-out` |
| `--timon-topbar-h`, `--timon-nav-w`, `--switch-w`, `--switch-h` | `kit-topbar-height`, `kit-nav-width`, `kit-switch-width`, `kit-switch-height` |
| `--breakpoint-phone`, `--breakpoint-desktop` | `sm:` (640), `lg:` (1024) |
| under `pointer: coarse` | `kit-coarse:` |
| a state colour at `--status-tint` | `bg-[color:color-mix(in_srgb,var(--kit-warning)_var(--kit-status-tint),transparent)]` |

- **Join classes with `cn` from `../cn`**, never the app's: the app's drops
  `text-kit-ui` when a text colour follows it.
- A figure that is behaviour, not paint, is a named constant in its component:
  quota thresholds (70, 90), context thresholds (40, 80), the tooltip's delay
  (500 ms), the logo's reveal (280 ms).
- `TODO(charter): no token for…`: use the size the sheet quotes, from Tailwind's
  scale (`h-8`, `size-10`) or between brackets. A radius off the scale takes the
  nearest one: 12 becomes `rounded-kit-card`, 16 becomes `rounded-kit-island`.
- The font is the page's. Code uses `font-mono` with a `code-font: <reason>`
  comment; figures that change take `tabular-nums`.
- `data-kit-theme="light"` or `"dark"` on an element paints that part in the
  other theme, `data-kit-density="expert"` in the tighter density. An overlay
  opens outside that part, so it takes the page's.

## Flat: the maintainer's rule over the charter

No border, no outline, no ring, no inset line around anything, at rest or in any
state. The only outline is the keyboard's focus ring. Where a sheet draws one:

| The sheet draws | Do instead |
|---|---|
| an outline on a `secondary` button or a neutral control | the fill `kit-control`, a veil that shows on every surface |
| a field's `--input` outline | the fill `kit-surface-sunken`; on hover, `KIT_FILL`. Never place a field on a sunken surface. Read-only: the same fill, fainter |
| the outline of an empty checkbox or radio, a switch's track | the fill `kit-control-off` (3:1) |
| the ring of surface around a slider's thumb | the track is cut out around the thumb, so the surface shows through |
| a red outline on a field in error | a tint of `kit-destructive` as the fill, the icon and the message under it |
| an outline for selected, active or dragged | a fill one surface up, the word, or the light the sheet describes |
| the idle dot's hollow ring | a full dot in `kit-state-idle` |
| an image's edge, a card's `--border` | nothing: the surface tells them apart |

Shadows are for what floats: `shadow-kit-2` (menu, toast, question box),
`shadow-kit-3` (dialog, drawer, sheet). The composer casts none: it is docked,
and the stack on it is opaque bands of the field's hue (`--kit-tray-tab`,
`--kit-tray-1`, `--kit-tray-2`), the strongest against the field.

## States

`states.ts` holds them; do not write your own.

- `KIT_FOCUS`, or `KIT_FOCUS_INSET` where the container clips: on everything the
  keyboard reaches. A bare `outline-none` is refused.
- `KIT_FILL`: the hover and the press. Say the fill in `--kit-fill`
  (`[--kit-fill:var(--kit-control)]`), not in a `bg-*` class.
- `KIT_PRESS`: the slight shrink of a button. `KIT_DISABLED`: faded, with the
  reason written beside it and tied by `aria-describedby`.
- For anything else, `kit-hover:` and `kit-press:` rather than `hover:` and
  `active:`: they stay quiet on a disabled or busy control, and on a tap.
- Every animation is behind `motion-safe:` or has its `motion-reduce:` version.
- Targets are 24 px at least, and `kit-touch-target` (44) under `kit-coarse:`. A
  text field is also `kit-coarse:text-base`, or iOS zooms on it.
- A menu entry's icon has no colour of its own.

## Shape of a component

- A function with its `ref` in the props (React 19), typed from the element it
  renders (`ComponentProps<'button'>`), which passes on what it does not use.
- `variant` and `size` carry the sheet's names. `className` comes last.
- It holds no data and calls no route: values and callbacks come from props.
- Put `'use client'` only on a file that uses a hook or a browser API.
- An overlay renders in a portal and poses `<NativeViewCover />`
  (`native-view-cover-coverage.test.ts` checks it), or it opens under the
  desktop app's browser. Tooltips and toasts do not.

## Text

What the caller knows (a label, a name) is a prop. What the component always says
(the words of a state, "Close", "Send") goes through `t()`, in a namespace of its
family's own, so that two families never edit the same file:
`locales/<tag>/kitDisplay.json` holds `{ "kitDisplay": { … } }`. Write it in all
11 languages, following `CONTRIBUTING-TRANSLATIONS.md`. The words of a state are
fixed: Working, Done, Waiting for your answer, Blocked, Idle.

## Tests

From `app/`, with a home of its own:

```bash
NODE_ENV=test TIMON_HOME=$(mktemp -d) npm test -- src/components/kit/display/status-pill.test.ts src/components/kit/kit.test.ts
```

A component's test mounts it with `mount` (`test-support.ts`) and checks what a
person gets: what it does on a click or a key, its name and its state for a
screen reader, what it says when empty, busy or in error. It does not list
classes: `kit.test.ts` already refuses an edge, a colour, a size or a `kit-`
class that does not exist. Then run `npm run typecheck`, `src/lib/ui-style-rules.test.ts`,
and `src/lib/locale-parity.test.ts` with `src/lib/locale-keys-used.test.ts` if you
added text. Look at the result in both themes and at phone width before you say
it is done: no test sees an unreadable colour.
