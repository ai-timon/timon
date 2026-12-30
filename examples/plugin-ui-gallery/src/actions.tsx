import React from 'react';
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
import { Icon, Row, options, plus, search, sheet, type Example } from './shared';
import { Columns, Line, Note, Show, Surface } from './specimen';

const trash = <Icon path="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7M10.5 11v5M13.5 11v5" />;
const redo = <Icon path="M19 12a7 7 0 1 1-2.2-5.1L19 9M19 4.5V9h-4.5" />;
const board = <Icon path="M5 5h5v14H5zM14 5h5v8h-5z" />;
const list = <Icon path="M5 7h14M5 12h14M5 17h14" />;
const dot = <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--kit-state-working)' }} />;

const percent = (value: number) => value + '%';
const filters = options('All', 'In progress', 'Blocked');
const modes = options('Basic', 'Expert');
const projects = options('Plum Studio', 'Moss Garden', 'Maple Works');
const places = options('Plum Studio', 'Moss Garden', 'Maple Works', 'Atlas', 'Delta', 'Ember', 'Forest', 'Harbor', 'Orchard', 'Summit', 'Valley');

const kinds = [
  { variant: 'primary', name: 'Primary', label: 'Create task' },
  { variant: 'secondary', name: 'Secondary', label: 'Run again' },
  { variant: 'ghost', name: 'Ghost', label: 'Cancel' },
  { variant: 'danger', name: 'Danger', label: 'Delete', icon: trash },
  { variant: 'link', name: 'Link', label: 'View task' },
] as const;
const buttonStates = [['Rest'], ['Hover', 'hover'], ['Pressed', 'press'], ['Keyboard focus', 'focus'], ['Disabled'], ['Loading']] as const;

export const actions: Record<string, Example> = {
  Button({ phone, report }) {
    return <>
      <Row label="Five variants, six states">
        <div style={{ display: 'grid', width: '100%', gap: '20px 16px', alignItems: 'center',
          gridTemplateColumns: phone ? 'repeat(2,minmax(0,1fr))' : '88px repeat(6,minmax(0,1fr))' }}>
          {!phone && <><span />{buttonStates.map(([state]) => <Note key={state}>{state}</Note>)}</>}
          {kinds.map(({ variant, name, label, ...kind }) => <React.Fragment key={variant}>
            <strong style={{ fontSize: 13, fontWeight: 600, gridColumn: phone ? '1 / -1' : undefined }}>{name}</strong>
            {buttonStates.map(([state, held]) => <Show key={state} as={held} note={phone && state}>
              <Button variant={variant} icon={'icon' in kind ? kind.icon : undefined} disabled={state === 'Disabled'} loading={state === 'Loading'}
                onClick={() => report(`${label} · demo only`)}
                style={held !== 'hover' && held !== 'press' ? undefined
                  : variant === 'link' ? { textDecoration: 'underline' } : variant === 'ghost' ? { color: 'var(--kit-foreground)' } : undefined}>{label}</Button>
            </Show>)}
          </React.Fragment>)}
        </div>
      </Row>
      <Row label="Three heights">
        <Show note="sm · 28"><Button variant="primary" size="sm" onClick={() => report('sm')}>Create</Button></Show>
        <Show note="md · 38, 32 in Expert"><Button variant="primary" onClick={() => report('md')}>Create task</Button></Show>
        <Show note="lg · 44"><Button variant="primary" size="lg" onClick={() => report('lg')}>Create task</Button></Show>
      </Row>
      <Row label="One primary, on the right"><Button variant="ghost" onClick={() => report('Canceled')}>Cancel</Button>
        <Button variant="primary" icon={plus} onClick={() => report('Task created')}>New task</Button></Row>
      <Row label="Say why it is disabled"><Button variant="primary" disabled aria-describedby="why-disabled">Create task</Button>
        <span id="why-disabled" style={{ fontSize: 13, color: 'var(--kit-muted-foreground)' }}>Add a title to create the task.</span></Row>
    </>;
  },
  IconButton({ report }) {
    const named = (trigger: React.ReactElement, label: string) => <Tooltip label={label}>{trigger}</Tooltip>;
    return <>
      <Row label="Three heights">{([['sm', '28'], ['md', '38'], ['lg', '44']] as const).map(([size, height]) =>
        <Show key={size} note={height}><IconButton variant="secondary" size={size} aria-label="Add" icon={plus} tooltip={named} onClick={() => report('Added')} /></Show>)}
        <Show note="ghost"><IconButton aria-label="Search" icon={search} tooltip={named} onClick={() => report('Search')} /></Show>
        <Show note="primary"><IconButton variant="primary" aria-label="Add" icon={plus} tooltip={named} onClick={() => report('Added')} /></Show>
      </Row>
      {(['secondary', 'ghost'] as const).map(variant => <Row key={variant} label={variant === 'ghost' ? 'Ghost' : 'Secondary'}>
        {buttonStates.map(([state, held]) => <Show key={state} as={held} note={state}>
          <IconButton variant={variant} aria-label="Run again" icon={redo} disabled={state === 'Disabled'} loading={state === 'Loading'} onClick={() => report('Run again')} />
        </Show>)}
      </Row>)}
    </>;
  },
  Input() {
    const field = { label: 'Search', icon: search, type: 'search' } as const;
    return <Row label="Eight states"><Columns min={210}>
      <Show fill note="Rest"><Input {...field} placeholder="Find a task…" /></Show>
      <Show fill as="hover" note="Hover"><Input {...field} placeholder="Find a task…" /></Show>
      <Show fill as="focus" note="Keyboard focus"><Input {...field} type="text" defaultValue="Welcome guide" /></Show>
      <Show fill note="Filled"><Input {...field} type="text" defaultValue="The studio’s welcome guide" /></Show>
      <Show fill note="Error, once the field is left"><Input label="Address" defaultValue="alex@studio" error="The end of the address is missing (.com, .org…)." /></Show>
      <Show fill note="Disabled"><Input label="Access key" disabled placeholder="Choose a project first" /></Show>
      <Show fill note="Read-only: can be selected and copied"><Input label="Identifier" readOnly defaultValue="plum-studio" /></Show>
      <Show fill note="Loading: typing stays possible"><Input {...field} type="text" loading defaultValue="Guide" /></Show>
      <Show fill note="Required, with help"><Input label="Title" required help="Visible to the whole team." /></Show>
    </Columns></Row>;
  },
  Textarea() {
    const text = 'Go over the welcome guide again, then check the links of the Team page before Thursday.';
    return <Row label="Note, counter, errors"><Columns min={280}>
      <Show fill note="A soft counter, inside the field"><Textarea label="Note for Sable" variant="with-counter" limit={500} note="Plain text" defaultValue={text} /></Show>
      <Show fill note="From 90%"><Textarea label="Summary" variant="with-counter" limit={92} note="Plain text" defaultValue={text} /></Show>
      <Show fill note="Past the limit, the text is kept"><Textarea label="Summary" variant="with-counter" limit={60} note="Plain text" defaultValue={text} /></Show>
      <Show fill note="Rest"><Textarea label="Brief" placeholder="What should change?" /></Show>
      <Show fill as="focus" note="Keyboard focus"><Textarea label="Brief" defaultValue="Keep the margins." /></Show>
      <Show fill note="Error"><Textarea label="Reason" required error="Add a reason before you send it back." /></Show>
      <Show fill note="Disabled"><Textarea label="Notes" disabled placeholder="Choose a project first" /></Show>
      <Show fill note="Read-only"><Textarea label="Notes" readOnly defaultValue="Approved on Tuesday." /></Show>
    </Columns></Row>;
  },
  Select() {
    const [project, setProject] = React.useState('Plum Studio');
    const [place, setPlace] = React.useState('');
    const [model, setModel] = React.useState('Balanced');
    const dotted = projects.map((option, index) => index ? option : { ...option, icon: dot });
    return <>
      <Row label="Open one: arrows, letters and Escape work"><Columns min={240}>
        <Show fill note="With a color dot"><Select label="Project" options={dotted} value={project} onValueChange={setProject} sheet={sheet} /></Show>
        <Show fill note="No choice yet · 11 options, searchable on a phone"><Select label="Destination" placeholder="Choose a project" options={places} value={place} onValueChange={setPlace} sheet={sheet} /></Show>
        <Show fill as="hover" note="Hover"><Select label="Project" options={projects} value={project} onValueChange={setProject} sheet={sheet} /></Show>
        <Show fill as="focus" note="Keyboard focus"><Select label="Project" options={projects} value={project} onValueChange={setProject} sheet={sheet} /></Show>
        <Show fill note="Error"><Select label="Destination" placeholder="Choose a project" options={projects} value="" onValueChange={setPlace} sheet={sheet} error="Choose a destination." /></Show>
        <Show fill note="Disabled"><Select label="Destination" options={projects} value="Atlas" placeholder="Not available" onValueChange={setPlace} disabled /></Show>
      </Columns></Row>
      <Row label="Small, at the end of a settings row">
        <Select size="sm" aria-label="Default model" options={options('Fast', 'Balanced', 'Thorough')} value={model} onValueChange={setModel} sheet={sheet} />
      </Row>
    </>;
  },
  PillTabs() {
    const [filter, setFilter] = React.useState('All');
    const [view, setView] = React.useState('Board');
    const [mode, setMode] = React.useState('Basic');
    const [theme, setTheme] = React.useState('Light');
    return <>
      <Row label="Two to five short choices">
        <Show note="Regular · 38"><PillTabs aria-label="Filter" options={filters} value={filter} onValueChange={setFilter} /></Show>
        <Show note="With icons"><PillTabs aria-label="View" value={view} onValueChange={setView}
          options={[{ value: 'List', label: 'List', icon: list }, { value: 'Board', label: 'Board', icon: board }]} /></Show>
      </Row>
      <Row label="Compact">
        <Show note="32"><PillTabs size="sm" aria-label="Filter" options={filters} value={filter} onValueChange={setFilter} /></Show>
        <Show as="focus" note="32 · keyboard focus"><PillTabs size="sm" aria-label="Filter" options={filters} value={filter} onValueChange={setFilter} /></Show>
        <Show note="28, in a settings row"><PillTabs size="xs" aria-label="Theme" options={options('Dark', 'Light', 'Auto')} value={theme} onValueChange={setTheme} /></Show>
      </Row>
      <Row label="Basic or Expert, on the frame"><Surface on="frame"><Line gap={16}>
        <PillTabs size="sm" aria-label="Mode" options={modes} value={mode} onValueChange={setMode} />
      </Line></Surface></Row>
      <Row label="Disabled"><PillTabs aria-label="Filter" value={filter} onValueChange={setFilter} options={filters.map((option, index) => ({ ...option, disabled: index === 2 }))} />
        <PillTabs aria-disabled aria-label="Filter" value="All" onValueChange={setFilter} options={filters} /></Row>
    </>;
  },
  Switch() {
    const [on, set] = React.useState(true);
    const [offline, setOffline] = React.useState(false);
    return <>
      <Row label="Acts at once">
        <Show note="On"><Switch label="Notify me when done" checked={on} onCheckedChange={set} /></Show>
        <Show note="Off"><Switch label="Offline mode" checked={offline} onCheckedChange={setOffline} /></Show>
      </Row>
      <Row label="States">
        <Show as="focus" note="Keyboard focus"><Switch label="Notify me when done" checked={on} onCheckedChange={set} /></Show>
        <Show note="Disabled, off"><Switch label="Offline mode" checked={false} onCheckedChange={set} disabled /></Show>
        <Show note="Disabled, on"><Switch label="Managed by your team" checked onCheckedChange={set} disabled /></Show>
      </Row>
    </>;
  },
  Checkbox() {
    const [chosen, set] = React.useState([true, true, false]);
    const [agreed, agree] = React.useState(false);
    return <>
      <Row label="Every state"><Columns min={230}>
        <Show note="Rest"><Checkbox label="Tell me at the end" /></Show>
        <Show as="hover" note="Hover"><Checkbox label="Include sub-agents" /></Show>
        <Show note="Checked"><Checkbox label="Attach the current page" defaultChecked /></Show>
        <Show note="Mixed"><Checkbox label="All projects (2 of 5)" checked="mixed" onChange={() => {}} /></Show>
        <Show as="focus" note="Keyboard focus"><Checkbox label="Keep the history" defaultChecked /></Show>
        <Show note="Error"><Checkbox label="I have read the terms" checked={agreed} onChange={event => agree(event.target.checked)}
          error={agreed ? undefined : 'Check this box to continue.'} /></Show>
        <Show note="Disabled"><Checkbox label="Offline mode" disabled /></Show>
        <Show note="Disabled, checked"><Checkbox label="Offline mode" disabled defaultChecked help="Set by your team." /></Show>
      </Columns></Row>
      <Row label="A group: the first box follows the others"><div style={{ display: 'grid', gap: 12 }}>
        <Checkbox label={`All files (${chosen.filter(Boolean).length} of 3)`} checked={chosen.every(Boolean) || (chosen.some(Boolean) ? 'mixed' : false)}
          onChange={event => set(chosen.map(() => event.target.checked))} />
        {['Route.md', 'Map.svg', 'Notes.md'].map((label, i) => <Checkbox key={label} label={label} checked={chosen[i]}
          onChange={() => set(chosen.map((v, j) => i === j ? !v : v))} />)}
      </div></Row>
    </>;
  },
  Radio: () => <>
    <Row label="One choice, saved with the form"><Radio label="Where does Indigo work?" defaultValue="here" options={[
      { value: 'here', label: 'On this computer' }, { value: 'sable', label: 'On Sable’s server' },
      { value: 'alex', label: 'On Alex’s server' }, { value: 'cloud', label: 'In the cloud', disabled: true },
    ]} /></Row>
    <Row label="States"><Columns min={210}>
      <Show as="hover" note="Hover, nothing chosen yet"><Radio label="Delivery" options={options('Immediately', 'Every morning')} /></Show>
      <Show as="focus" note="Keyboard focus"><Radio label="Delivery" defaultValue="Every morning" options={options('Immediately', 'Every morning')} /></Show>
      <Show note="Error"><Radio label="Delivery" error="Choose when to deliver." options={options('Immediately', 'Every morning')} /></Show>
    </Columns></Row>
  </>,
  Slider() {
    const [level, change] = React.useState(65);
    const [zoom, setZoom] = React.useState(40);
    return <><Row label="Drag it, or use the arrow and Page keys"><Columns min={300}>
      <Show fill note="With its bounds"><Slider variant="with-bounds" label="Light intensity" value={level} onValueChange={change} formatValue={percent} /></Show>
      <Show fill note="Steps of 5"><Slider label="Zoom" step={5} value={zoom} onValueChange={setZoom} formatValue={percent} /></Show>
    </Columns></Row>
      <Row label="States"><Columns min={300}>
        <Show fill as="hover" note="Hover"><Slider label="Zoom" value={40} onValueChange={() => {}} formatValue={percent} /></Show>
        <Show fill as="press" note="Pressed, dragged"><Slider label="Zoom" value={40} onValueChange={() => {}} formatValue={percent} /></Show>
        <Show fill as="focus" note="Keyboard focus"><Slider label="Zoom" value={80} onValueChange={() => {}} formatValue={percent} /></Show>
        <Show fill note="Disabled"><Slider label="Zoom" disabled value={30} onValueChange={() => {}} formatValue={percent} /></Show>
      </Columns></Row></>;
  },
  SearchTrigger({ report }) {
    const [open, show] = React.useState(false);
    const trigger = { globalShortcut: false, onOpen: () => show(true) };
    return <>
      <Row label="On the frame: no fill until hover"><Surface on="frame"><Line gap={16}>
        <Show note="Rest"><SearchTrigger {...trigger} /></Show>
        <Show as="hover" note="Hover"><SearchTrigger {...trigger} /></Show>
        <Show as="focus" note="Keyboard focus"><SearchTrigger {...trigger} /></Show>
      </Line></Surface></Row>
      <Row label="In an island: a sunken fill">
        <Show note="Rest"><SearchTrigger {...trigger} variant="island" label="Find a conversation" /></Show>
        <Show as="hover" note="Hover"><SearchTrigger {...trigger} variant="island" label="Find a conversation" /></Show>
        <Show note="Another shortcut"><SearchTrigger {...trigger} variant="island" label="Find a file" shortcut={<Kbd sunken>Ctrl P</Kbd>} /></Show>
      </Row>
      <Row label="In the phone’s bar"><SearchTrigger {...trigger} variant="phone" /></Row>
      <CommandPalette open={open} onOpenChange={show} shortcut={false} results={[
        { id: 'notes', group: 'pages', label: 'Atlas notes', run: () => report('Atlas notes') },
      ]} />
    </>;
  },
};
