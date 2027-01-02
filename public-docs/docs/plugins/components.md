---
title: Which component for which need
sidebar_position: 15.5
---

A guide for people and coding agents who build a screen of Timon or of a
plugin. **Reuse one of these 64 components before you create one.** Find the need
below, take the component, and give it data and callbacks: none of them calls a
route or keeps your records.

## Before you write any interface

1. Write each need in plain words, with the states of the screen: empty, loading,
   error, one item, many items, long text, phone.
2. Take the **first** matching row of the tables below.
3. Look the component up in the gallery, then import it.
4. No row matches? Compose existing components. If that does not work, say which
   need is missing instead of drawing a look-alike.

| Where you work | Import |
| --- | --- |
| A plugin (`apiVersion: 43`) | `import { KitButton } from '@timon/ui'` (the name with `Kit` in front) |
| The Timon app (`app/src`) | `import { Button } from '@/components/kit/actions'` (by family: `actions`, `display`, `overlays`, `conversation`, `product`) |

The gallery is an example plugin: install
`examples/plugin-ui-gallery` and open `/ui-gallery`
([Example cookbook](examples.md#ui-gallery)). Each component has its own screen,
for example `/ui-gallery?component=Dialog`.

## Act

| Need | Use | Not |
| --- | --- | --- |
| The one main action of a screen or a dialog | `Button variant="primary"` | A second primary beside it |
| Another action beside it | `Button` (secondary) | |
| Cancel, or an action repeated on every row or in a bar | `Button variant="ghost"` | |
| An action that cannot be undone | `Button variant="danger"`, confirmed by `Dialog variant="alert"` | `danger` for something reversible |
| Go elsewhere without changing anything | `Button variant="link"` | |
| A well-known action with a clear icon | `IconButton` with `aria-label`, plus `Tooltip` | An ambiguous icon alone |
| Several actions behind one button | `Menu` | A menu inside a menu inside a menu |
| Actions on an item by right click or long press | `ContextMenu`, with the same actions reachable elsewhere | The only way to an action |
| Find and launch anything from the keyboard | `CommandPalette` | |
| The search entry of a top bar or an island | `SearchTrigger` | An `Input` |

## Choose

| Need | Use | Not |
| --- | --- | --- |
| Yes or no, applied at once | `Switch` | `Checkbox` |
| 2 to 5 short options that change how the same view is shown | `PillTabs` | `Tabs` |
| Another view of the same object | `Tabs` | `PillTabs` |
| More than 5 options, or long ones | `Select` | A wall of radios |
| 2 to 5 exclusive options in a form, with a line of help | `Radio` | |
| Independent choices sent with a form, or rows to select | `Checkbox` | |
| A value on a continuous range | `Slider` | A slider for 3 values |
| A setting with its title and description | `SettingsRow` holding a `Switch`, `Select` or `PillTabs` | A row built by hand |

## Enter text

| Need | Use | Not |
| --- | --- | --- |
| One line | `Input` with a visible `label` | A placeholder as the only label |
| Several lines | `Textarea` | |
| A message inside a conversation with a TIM | `Composer`, with `ContextRing` and `QueuedTurnsPanel` | A textarea and a button |
| A message to a TIM from any page | `AskBox` | |
| The composer's project, branch and model on a phone | `ComposerContext` | |

## Wait and follow

| Need | Use | Not |
| --- | --- | --- |
| Content whose shape is known | `Skeleton` | A spinner in an empty island |
| A known progress | `Progress` | |
| A capacity with thresholds | `Progress variant="thresholds"` | |
| A TIM working on something | `Progress variant="beam"` | |
| No known shape or progress | `Progress variant="indeterminate"` | |
| A button whose action is running | `Button loading` | Swapping the label for a spinner |
| The context a conversation has used | `ContextRing` | |
| Provider quotas | `QuotaRings` opening `QuotaPanel` | |
| Who works on what, and which files | `WorkspaceDetails` | |

## Inform

| Need | Use | Not |
| --- | --- | --- |
| A result that is not visible here, or an undo | `Toast` | A toast for what is visible in place |
| The list behind the notification bell | `NotificationFeed` | |
| The state of a TIM or a task on a card | `StatusPill` | A coloured tag |
| The state of a TIM in a bar, a menu, a tab | `StatusDot` | |
| A number beside an entry, or a badge | `Count` | |
| A theme, a kind of work, a project | `Tag` | A `Tag` to say a state |
| A keyboard shortcut | `Kbd` | |
| The name of an icon, on hover or focus | `Tooltip` | Anything essential |
| Nothing yet, loading, or a failed load | `StatePanel` (`empty`, `empty-compact`, `loading`, `error`) | A bare sentence |

## Ask and confirm

| Need | Use |
| --- | --- |
| Confirm before something that cannot be undone | `Dialog variant="alert"` |
| A short form to finish before going on | `Dialog variant="form"` |
| Create a TIM or a project | `Dialog variant="creation"`, with `HorizonScene` |
| A TIM asks a question | `DecisionCard` |
| A TIM asks to run a command | `PermissionCard` |
| A TIM proposes a plan | `PlanCard` |
| A TIM asks for an option or a structured answer | `ElicitationCard` |

While such a card waits for an answer, it sits above the composer, stuck there:
it does not scroll with the conversation. In a conversation you build, pass it
to `Composer` as `waiting`; several cards go in an array and pile up. Once
answered, the card leaves `waiting` and takes its place in the conversation.

## Show content

| Need | Use | Not |
| --- | --- | --- |
| Several fields compared across many items | `Table` | A table on a phone: a list of `ListRow` |
| A list of conversations, TIMs, people | `ListRow` | |
| The work a row of that list has started | `ListRow level={2}` under it, without a head | A third level |
| A turn of a conversation | `MessageBubble`, with `ReplyQuote` | |
| A tool a TIM used | `ToolCard` | |
| Code, a command, an output | `CodeBlock` | |
| Messages waiting while a TIM works | `QueuedTurnsPanel` | |
| A person / a TIM beside its name | `Avatar` / `AgentHead` | |
| The graph of the notes and the memory | `BrainPage` | |
| Tasks by column, or one task | `KanbanColumn`, `KanbanCard` | A card built by hand |

## Overlay, shell and navigation

| Need | Use | Not |
| --- | --- | --- |
| Anything above the page on a phone | `Sheet` (`Dialog` and `Popover` turn into one) | A centred box |
| Details to read beside the work | `Drawer` | |
| Rich content anchored to a control | `Popover` | |
| A work area of a screen | `Island`, inside `KitIslandWorkspace` / `IslandWorkspace` | A line between two areas |
| The application bar | `TopBar` | |
| The menu of pages, and the phone's bottom bar | `VerticalNav`, `NavItem` | |
| The TIMs of the top bar | `AgentTab`, grouped by `AgentTabList` | |
| The TIMs of the phone's home, or one picked by thumb, project by project if need be | `HomeAgents`, `AgentWheel` | |
| The brand | `Logo` | A redrawn mark |
| A welcome scene, and a name or figure on it | `HorizonScene`, `ScenePlaque` | On a work screen |

## Choosing between close ones

- Count the options: 2 applied at once is a `Switch`; 2 to 5 are `PillTabs`
  (display) or `Radio` (form); more than 5 is a `Select`.
- Effect at once: `Switch`, `PillTabs`, `SettingsRow`. Effect on submit:
  `Checkbox`, `Radio`, `Select` in a form.
- Irreversible: confirm first. Reversible: do it, then offer Undo in a `Toast`.
- Known shape: `Skeleton`. Known progress: `Progress`. Neither: indeterminate.

## What each component needs

Standard HTML attributes pass through. This is what is particular to each one;
the gallery's source (`examples/plugin-ui-gallery/src/`) shows every one in use.

| Component | Give it |
| --- | --- |
| `Button` | `variant`, `size` (`sm`, `md`, `lg`), `icon`, `loading` |
| `IconButton` | `aria-label`, `icon`, `tooltip={(trigger, name) => …}` |
| `Input`, `Textarea` | `label`, `help`, `error`; `Textarea variant="with-counter" limit`, `note` for a few words facing the counter; no label in a `SettingsRow`, and `Input size="sm"` there |
| `Select` | `label`, `value`, `options` (with an `icon` if useful), `onValueChange`, `placeholder`, `sheet={(content, close) => <Sheet …>}` for phones; `size="sm"` and no label in a `SettingsRow` |
| `PillTabs` | `aria-label`, `value`, `options` (with an `icon` if useful), `onValueChange`, `size` (`md`, `sm`, `xs` in a `SettingsRow`) |
| `Switch` | `checked`, `onCheckedChange`, `label` |
| `Checkbox`, `Radio` | `label`; `checked` (or `'mixed'`) / `options`, `onValueChange` |
| `Slider` | `label`, `value`, `onValueChange`, `formatValue` |
| `SearchTrigger` | `onOpen`; `label` when it does not look through everything; `globalShortcut={false}` if your screen already has one |
| `StatusDot`, `StatusPill` | `state`: `working`, `waiting`, `done`, `blocked`, `idle`; `StatusDot label` for the words of that state in its place |
| `Tag` | `family` (colour), `label`; `variant="clickable"` or `"removable"` |
| `Count`, `Kbd` | `value` / children |
| `Avatar` | `name`, `src`; `decorative` beside the written name |
| `Progress` | `label`, `value`, `variant`; `detail` under the bar, `valueText` for a figure other than a percentage |
| `Skeleton` | `variant` (`line`, `block`, `avatar`, `pill`) |
| `StatePanel` | `variant`, then `title`, `description`, its action (`actionLabel`, `actionIcon`, `onAction`) or `onRetry` and `cause` |
| `Table` | `label`, `columns` (`numeric`, `sortable`, `muted`), `rows`, `sort`, `onSort`; `variant="selectable"` adds `selected`, `onSelectionChange`, `checkbox` |
| `ListRow` | `title`, `head`, `subtitle`, `time`, `status`, `onClick` or `href`; `titleLines={2}`, `subtitleLines={2}` for texts that would be cut in a narrow list; `level={2}` for what belongs to the row above it |
| `SettingsRow` | `title`, optional `description`, `variant` (`switch`, `select`, `segmented`, `stacked`, `field`, `action`, `value`, `link` with `onOpen`), `control={(props) => …}`; `head`, `aside` for quiet actions, `error`, `below`, `highlighted` |
| `NotificationFeed` | `items` (each may carry an `action`, a small button under its text), `onOpen`, `onMarkRead` |
| `Dialog` | `open`, `onOpenChange`, `title`, `action`, `onAction(formData)`, `icon` for an alert, `scene` for a creation |
| `Sheet`, `Drawer` | `open`, `onOpenChange`, `title`, `actions`; `header` (`full`, `title`, `hidden`) and `icon` on a `Sheet` |
| `Popover` | `trigger`, `title` |
| `Menu`, `ContextMenu` | `trigger`, `title`, `groups` (each item: `label`, `onSelect`, `danger`, `disabledReason`) |
| `Tooltip` | `label`, `shortcut`, one child |
| `Toast` | `items` (`title`, `detail`, `icon`, `action`), `onDismiss` |
| `CommandPalette` | `open`, `onOpenChange`, `results` (`id`, `group`, `label`, `run`, `recent` to list it before anything is typed), `defaultQuery`; for a search of one thing only, `placeholder` and `emptyHint` |
| `Island` | `title`, `header` (right after the title), `actions` (at the far end), `variant`; `compact` for islands side by side |
| `TopBar` | `homeHref`, `contentId`, `notifications`, `menu`, and its slots |
| `VerticalNav`, `NavItem` | `groups` / `href`, `icon`, `label`, `active`, `count` (a number), `attention` |
| `Tabs` | `label`, `tabs` (`value`, `label`, `content`) |
| `Logo` | `href`, `variant`, `size`, `word` |
| `MessageBubble`, `ReplyQuote` | `variant`, `name`, `elapsed` / `author`, `time` |
| `ToolCard` | `variant`, `name`, `icon`, `output`; or `variant="stack"` with `tools` |
| `CodeBlock` | `code`, `language`, `variant` |
| `QueuedTurnsPanel` | `turns`, `onEdit`, `onRemove` |
| `Composer` | `name`, `value`, `onChange`, `onSend`, `onStop`, `onQueue`, `onAttach`, `onDictate`, `model`, `onModel`, `project`, `branch`, `onContext`, `attachments`, `onRemoveAttachment`, `waiting`, `queue`; on a phone `variant="phone"`, `hand` (`left` or `right`), `corner`, `phoneContext` |
| `ComposerContext` | `project`, `branch`, `folder`, `model`, `renderSheet`, `onCopy`, `onChangeContext` |
| `ContextRing` | `used`, `limit` (`null` when unknown), `renderPanel` |
| `AskBox` | `open`, `recipient`, `recipients`, `onRecipient`, `value`, `onChange`, `onSubmit`, `onOpenConversation`, `answer`, `pageJoined`, `question` (what the TIM asks, such as a `DecisionCard`, in the place of the message) |
| `DecisionCard` | `question`, `primary`, `secondary`, `onAnswer`; or `questions`, `onAnswers`; `progress` and `onProgressChange` together to keep the answers yourself, so that they outlive the card |
| `PermissionCard` | `name`, `command`, `effect`, `seconds`, `onDecide` |
| `PlanCard` | `title`, `groups`, `onLaunch` |
| `ElicitationCard` | `title`, `variant` (`options` or `form`), `onSubmit` |
| `AgentHead`, `AgentTab` | `name`, `state`, `variant`, or `look` for a mascot drawn by Timon / `agent`, `selected`, `duration`, `waiting` |
| `AgentWheel` | `agents`, `onChoose`, `onShowAll`, `variant` (`right-handed`, `left-handed`), `chosen`; for a second ring, `projects` (`id`, `name`, `color`, `icon`, `agents`, each with a `detail`) and what it adds: `project`, `onProject`, `onNew` or `add`, `onMenu`, `renderHead`, `anchor`, `open`, `onOpenChange`, `onMove` |
| `HomeAgents` | `agents`, `onChoose`, `onShowAll`; `waiting` lists who needs the user |
| `WorkspaceDetails` | `task` (or `null`), `members`, `files`, `onSeeAll`, `onClose`; `variant="sheet"` inside a `Sheet` |
| `KanbanColumn`, `KanbanCard` | `name`, `dot`, `count` / `title`, `kind`, `agent`, `state`, `actions` |
| `QuotaRings`, `QuotaPanel` | `providers` (`name`, `mark`, `fiveHours`, `sevenDays`, `history`, `note`) / `variant`, `onRefresh` |
| `HorizonScene`, `ScenePlaque` | `variant`, `agents`, `greeting` or `heading` / children, `dot`, `state` or `figure` |
| `BrainPage` | `notes`, `now`, `rules`, `dreams`, `mapStyle`, `onDecision`, `onOpenNote`, `renderSheet` |

With `projects`, `AgentWheel` puts the projects on a ring around the TIMs of the
one chosen. A tap opens it; a finger may also press, slide to a project, rest on
it and lift on a TIM. Both rings turn when they hold more than they show (four
TIMs, five projects). Give `anchor` the element of a button of your page to open
the wheel around it instead of the floating one, and leave its clicks to the
wheel. `add` puts a **+** of your own in the place of the one of `onNew`.
`project` is the one the wheel opens on; with `onProject`, your page keeps it,
and `project` is the one on screen at any time. With `onMove`, a person can
press and hold the button, then drag it along either edge: it says the side
(`hand`) and how far down the window the middle of the button goes (`height`,
from 0 to 1, or `null` for its own corner). Keep both, and put your button
there. Without `onShowAll` there is no search. Without `projects` the wheel has
one ring, and ignores the rest of that list.

To show an overlay open in a guide or a preview, add `inline` to `Dialog`,
`Sheet`, `Drawer`, `Popover`, `Menu`, `ContextMenu`, `Tooltip`, `Toast`,
`CommandPalette` or `AskBox`: it is drawn in the page and never takes the focus.

## Rules that hold everywhere

- **Flat.** No border, no outline, no separator line: space, grouping and surface
  contrast. The only outline is the keyboard's focus ring, which the components
  draw themselves.
- A state is always a word; colour and dot repeat it.
- One primary button per screen or dialog, labelled with a verb.
- Never restyle a component to make another one: ask for the variant.
- Text you pass in goes through your translator (`createTranslator` in a plugin,
  `t()` in the app). An error says what happened, then what to do.
- Check dark, light and a phone width before you say it is done.
