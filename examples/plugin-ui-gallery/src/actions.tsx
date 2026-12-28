import React, { useState } from 'react';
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
} from '@timon/ui';
import { Row, Stack, options, plus, search, sheet, star, views, type Example } from './shared';

export const actions: Record<string, Example> = {
  Button({ report }) {
    return <>
      <Row label="Priority">
        <Button variant="primary" icon={plus} onClick={() => report('Draft created')}>Create draft</Button>
        <Button onClick={() => report('Draft saved')}>Save</Button>
        <Button variant="ghost" onClick={() => report('Canceled')}>Cancel</Button>
        <Button variant="link" onClick={() => report('Version 3 · Alex')}>View history</Button>
      </Row>
      <Row label="Sizes">{(['sm', 'md', 'lg'] as const).map(size =>
        <Button key={size} size={size} onClick={() => report(size)}>Preview</Button>)}</Row>
      <Row label="Busy · unavailable · destructive">
        <Button loading>Saving</Button><Button disabled>Publish</Button>
        <Button variant="danger" onClick={() => report('Demo only · nothing was deleted')}>Delete draft</Button>
        <span>Review the draft before publishing.</span>
      </Row>
    </>;
  },
  IconButton({ report }) {
    return <Row label="Hover or focus for a name">{(['primary', 'secondary', 'ghost'] as const).map(variant =>
      <IconButton key={variant} variant={variant} aria-label="Add note" icon={plus} onClick={() => report('Note added')}
        tooltip={(trigger, label) => <Tooltip label={label}>{trigger}</Tooltip>} />)}
      <IconButton aria-label="Saving" loading icon={star} /><IconButton aria-label="Saved" disabled icon={star} /></Row>;
  },
  Input() {
    return <Row label="Empty · filled · invalid · busy · disabled"><Stack>
      <Input label="Search" icon={search} placeholder="Find a note" type="search" />
      <Input label="Workspace" defaultValue="Atlas" help="Visible to the team" />
      <Input label="Address" defaultValue="alex@" error="Enter a complete email address." />
      <Input label="Folder" loading defaultValue="Sketches" /><Input label="Owner" disabled defaultValue="Alex" />
    </Stack></Row>;
  },
  Textarea() {
    return <Row label="Free text · counter · invalid"><Stack>
      <Textarea label="Brief" placeholder="What should change?" />
      <Textarea label="Summary" variant="with-counter" limit={80} defaultValue="Make the route easy to follow." />
      <Textarea label="Notes" error="Add a note before saving." required />
    </Stack></Row>;
  },
  Select() {
    const [value, change] = useState('Atlas');
    const choices = options('Atlas', 'Delta', 'Ember', 'Forest', 'Harbor', 'Lake', 'Orchard', 'Peak', 'Summit', 'Trail', 'Valley');
    return <Row label="11 options · searchable on a phone"><Stack>
      <Select label="Project" options={choices} value={value} onValueChange={change} sheet={sheet} />
      <Select label="Destination" options={choices} value="" onValueChange={change} sheet={sheet} error="Choose a destination." disabled />
    </Stack></Row>;
  },
  PillTabs() {
    const [value, change] = useState('Board');
    return <Row label="Regular · compact · unavailable"><Stack>{(['md', 'sm'] as const).map(size =>
      <PillTabs key={size} size={size} aria-label="Layout" value={value} onValueChange={change}
        options={[...views, { value: 'extra', label: 'Grid', disabled: true }]} />)}</Stack></Row>;
  },
  Switch() {
    const [on, set] = useState(true);
    return <Row label="Immediate settings"><Stack>
      <Switch label="Show badges" checked={on} onCheckedChange={set} />
      <Switch label="Hide badges" checked={!on} onCheckedChange={hide => set(!hide)} />
      <Switch label="Managed by your team" checked={false} onCheckedChange={set} disabled />
    </Stack></Row>;
  },
  Checkbox() {
    const [selected, set] = useState([true, false]);
    return <Row label="Select one or both"><Stack>
      <Checkbox label="All files" checked={selected.every(Boolean) || (selected.some(Boolean) ? 'mixed' : false)}
        onChange={event => set(selected.map(() => event.target.checked))} />
      {selected.map((checked, i) => <Checkbox key={i} label={i ? 'Map.svg' : 'Route.md'} checked={checked}
        onChange={() => set(selected.map((v, j) => i === j ? !v : v))} />)}
      <Checkbox label="Archive" disabled help="Read only" />
    </Stack></Row>;
  },
  Radio: () => <Row label="One choice"><Radio label="Delivery" defaultValue="Daily"
    options={[...options('Immediately', 'Daily'), { value: 'weekly', label: 'Weekly', disabled: true }]} /></Row>,
  Slider() {
    const [level, change] = useState(35);
    return <Row label="Continuous · stepped · disabled"><Stack>
      <Slider label="Volume" value={level} onValueChange={change} formatValue={v => v + '%'} />
      <Slider variant="with-bounds" label="Zoom" step={5} value={level} onValueChange={change} />
      <Slider label="Locked" disabled value={65} onValueChange={change} />
    </Stack></Row>;
  },
  SearchTrigger({ report }) {
    const [open, show] = useState(false);
    return <Row label="Frame · island · phone">{(['frame', 'island', 'phone'] as const).map(variant =>
      <SearchTrigger key={variant} globalShortcut={false} variant={variant} shortcut={<Kbd>Ctrl K</Kbd>} onOpen={() => show(true)} />)}
      <CommandPalette open={open} onOpenChange={show} shortcut={false} results={[
        { id: 'notes', group: 'pages', label: 'Atlas notes', run: () => report('Atlas notes') },
      ]} /></Row>;
  },
};
