import React from 'react';
import {
  KitDialog as Dialog,
  KitSheet as Sheet,
  KitDrawer as Drawer,
  KitPopover as Popover,
  KitMenu as Menu,
  KitContextMenu as ContextMenu,
  KitTooltip as Tooltip,
  KitToast as Toast,
  KitCommandPalette as CommandPalette,
  KitIsland as Island,
  KitTopBar as TopBar,
  KitVerticalNav as VerticalNav,
  KitNavItem as NavItem,
  KitTabs as Tabs,
  KitLogo as Logo,
  KitAgentTabList as AgentTabList,
  KitAvatar as Avatar,
  KitButton as Button,
  KitCount as Count,
  KitDecisionCard as DecisionCard,
  KitHorizonScene as HorizonScene,
  KitIconButton as IconButton,
  KitInput as Input,
  KitIslandWorkspace as IslandWorkspace,
  KitKbd as Kbd,
  KitPillTabs as PillTabs,
  KitQuotaRings as QuotaRings,
  KitSearchTrigger as SearchTrigger,
  KitSelect as Select,
  KitStatusDot as StatusDot,
  KitStatusPill as StatusPill,
  KitSwitch as Switch,
  KitToolCard as ToolCard
} from '@timon/ui';
import { Board, On, State } from './board';
import { Tim, timFace } from './mascots';
import { Icon, Row, Stack, options, plus, search, star, type Example } from './shared';

const noop = () => {};
const icons = {
  pen: <Icon path="M4 20l1-5L15 5a2 2 0 0 1 4 4L9 19ZM13 7l4 4" />,
  copy: <Icon path="M9 9h10v10H9ZM15 9V5H5v10h4" />,
  link: <Icon path="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" />,
  pin: <Icon path="M9 4h6l-1 6 3 3H7l3-3ZM12 13v7" />,
  move: <Icon path="M4 6h6l2 2h8v10H4ZM10 13h6M13 10l3 3-3 3" />,
  trash: <Icon path="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  redo: <Icon path="M19 8v4h-4M19 12a7 7 0 1 0-2 5" />,
  home: <Icon path="M4 11l8-7 8 7v9h-5v-6H9v6H4Z" />,
  list: <Icon path="M4 6h3M4 12h3M4 18h3M11 6h9M11 12h9M11 18h9" />,
  chat: <Icon path="M4 5h16v11H9l-5 4Z" />,
  folder: <Icon path="M4 6h6l2 2h8v10H4Z" />,
  bolt: <Icon path="M13 3 5 14h6l-1 7 8-11h-6Z" />,
  brain: <Icon path="M12 5v14M9 4a3 3 0 0 0-3 4 3 3 0 0 0 0 6 3 3 0 0 0 4 5h2M15 4a3 3 0 0 1 3 4 3 3 0 0 1 0 6 3 3 0 0 1-4 5h-2" />,
  bell: <Icon path="M6 17v-6a6 6 0 0 1 12 0v6l1 2H5ZM10 21h4" />,
  gear: <Icon path="M9 12a3 3 0 1 0 6 0 3 3 0 0 0-6 0M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2" />,
  board: <Icon path="M4 5h4v14H4ZM10 5h4v9h-4ZM16 5h4v12h-4Z" />,
  moon: <Icon path="M19 14A8 8 0 0 1 10 5a8 8 0 1 0 9 9Z" />,
  open: <Icon path="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />,
  more: <Icon path="M5 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M17 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0" />,
  menu: <Icon path="M4 7h16M4 12h16M4 17h10" />,
};

/** The page an overlay covers, with the scrim when the overlay is modal. */
function Stage({ scrim, align = 'center', height, pad = 16, children }: React.PropsWithChildren<{ scrim?: boolean; align?: string; height?: number; pad?: number }>) {
  const bar = (width: string) => <span style={{ height: 12, width, borderRadius: 6, background: 'color-mix(in srgb, var(--kit-surface-0), var(--kit-foreground) 14%)' }} />;
  const block = <span style={{ height: 72, borderRadius: 'var(--kit-radius-card)', background: 'var(--kit-surface-1)' }} />;
  return <div style={{ position: 'relative', display: 'grid', alignItems: align, justifyItems: 'center', minWidth: 0, minHeight: height, padding: pad, overflow: 'hidden',
    gridTemplateColumns: 'minmax(0,1fr)', borderRadius: 'var(--kit-radius-card)', background: 'var(--kit-surface-0)' }}>
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, display: 'grid', alignContent: 'start', gap: 12, padding: 20 }}>
      {bar('40%')}{bar('70%')}{block}{bar('60%')}{block}
    </div>
    {scrim && <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'var(--kit-scrim)' }} />}
    <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', justifyItems: 'center', width: '100%', minWidth: 0 }}>{children}</div>
  </div>;
}
/** A phone's width, the sheet at its foot. */
const Foot = ({ children }: React.PropsWithChildren) => <div style={{ width: '100%', maxWidth: 390 }}><Stage scrim align="end" height={360} pad={0}>{children}</Stage></div>;

const group = (...items: React.ComponentProps<typeof Menu>['groups'][number]['items']) => ({ items });
function actions(report: (text: string) => void): React.ComponentProps<typeof Menu>['groups'] {
  const say = (label: string) => () => report(label);
  return [
    group({ label: 'Rename', icon: icons.pen, shortcut: 'F2', onSelect: say('Rename') },
      { label: 'Duplicate', icon: icons.copy, shortcut: 'Ctrl D', onSelect: say('Duplicate') },
      { label: 'Copy link', icon: icons.link, shortcut: 'Ctrl C', onSelect: say('Copy link') }),
    group({ label: 'Pin', icon: icons.pin, onSelect: say('Pin') },
      { label: 'Move to', icon: icons.move, submenu: [group({ label: 'Prune Studio', onSelect: say('Moved') }, { label: 'Moss Garden', onSelect: say('Moved') })] }),
    group({ label: 'Delete…', icon: icons.trash, shortcut: 'Del', danger: true, onSelect: say('Delete') }),
  ];
}
function View({ report, children }: { report: (text: string) => void; children: (groups: React.ComponentProps<typeof Menu>['groups']) => React.ReactNode }) {
  const [hours, show] = React.useState(true);
  return <>{children([{ title: 'Show', items: [
    { label: 'Times', checked: hours, onSelect: () => show(!hours) },
    { label: 'Costs', onSelect: () => report('Costs') },
    { label: 'Subagents', onSelect: () => report('Subagents') },
    { label: 'Shared notes', disabledReason: 'Private project' },
  ] }])}</>;
}

const page = (label: string, icon: React.ReactNode, rest: Partial<React.ComponentProps<typeof NavItem>> = {}) => ({ href: '#' + label, label, icon, ...rest });
const decisions = page('Decisions', icons.list, { count: 2, countLabel: '2 waiting', attention: true });
const basic = [
  { ...page('Home', icons.home, { active: true }), bottom: 1 as const }, { ...decisions, bottom: 3 as const },
  { ...page('Conversations', icons.chat), bottom: 2 as const }, page('Projects', icons.folder), page('Automations', icons.bolt),
  page('Brain', icons.brain), page('Notifications', icons.bell, { count: 5 }),
];
const settings = page('Settings', icons.gear);
/** One open page for every nav on the screen. */
function usePages(report: (text: string) => void, leave = noop) {
  const [current, open] = React.useState('Home');
  const wire = <T extends { label: string }>(entry: T) => ({ ...entry, active: entry.label === current,
    onClick: (event: React.MouseEvent) => { event.preventDefault(); open(entry.label); report(entry.label); leave(); } });
  return { groups: [basic.map(wire)], settings: wire(settings), wire };
}

const team = [
  { name: 'Cannelle', state: 'waiting' as const, face: timFace('cannelle', 'waiting') },
  { name: 'Indigo', state: 'working' as const, face: timFace('indigo', 'working') },
  { name: 'Mousse', state: 'blocked' as const, face: timFace('mousse', 'blocked') },
];
const quotas = [
  { name: 'Provider A', mark: star, fiveHours: { used: 42 }, sevenDays: { used: 18 } },
  { name: 'Provider B', mark: plus, fiveHours: { used: 74 }, sevenDays: { used: 51 } },
  { name: 'Provider C', mark: search, fiveHours: { used: 12 }, sevenDays: { used: 6 } },
];
function Bar({ expert: first, report }: { expert: boolean; report: (text: string) => void }) {
  const [mode, set] = React.useState(first ? 'expert' : 'basic');
  const [open, choose] = React.useState('');
  const tabs = (variant?: 'state-dots') => <AgentTabList aria-label="Team" variant={variant} onShowAll={() => report('The whole team')}
    tabs={team.map(agent => ({ agent, selected: open === agent.name, onClick: () => choose(agent.name) }))} />;
  const bell = <span style={{ position: 'relative', display: 'inline-flex' }}>
    <IconButton icon={icons.bell} aria-label="Notifications, 2 waiting" onClick={() => report('Notifications')} />
    <Count aria-hidden="true" value={2} variant="badge" attention style={{ pointerEvents: 'none', insetInlineEnd: 2, top: 2 }} /></span>;
  return <div style={{ overflow: 'hidden', borderRadius: 'var(--kit-radius-card)' }}>
    <TopBar expert={mode === 'expert'} contentId="gallery-content" homeHref="#gallery-content" tabs={tabs()} heads={tabs('state-dots')}
      search={<SearchTrigger globalShortcut={false} shortcut={<Kbd>Ctrl K</Kbd>} onOpen={() => report('Search')} />}
      compactSearch={<SearchTrigger globalShortcut={false} variant="phone" onOpen={() => report('Search')} />}
      quotas={<QuotaRings providers={quotas} onClick={() => report('Quotas')} />}
      mode={<PillTabs aria-label="Mode" options={[{ label: 'Basic', value: 'basic' }, { label: 'Expert', value: 'expert' }]} value={mode} onValueChange={set} size="sm" />}
      notifications={bell} account={<Avatar name="Alex" />} menu={<IconButton icon={icons.menu} aria-label="Menu" onClick={() => report('Menu')} />} /></div>;
}

const found: React.ComponentProps<typeof CommandPalette>['results'] = [
  { id: 'indigo', group: 'agents', label: 'Indigo', detail: 'idle', icon: <Tim name="indigo" size={24} />, run: noop,
    actions: [{ id: 'side', label: 'Open on the right', icon: icons.open, run: noop }, { id: 'tab', label: 'Open in a tab', icon: plus, run: noop }] },
  { id: 'ask', group: 'agents', label: 'Ask Indigo…', icon: icons.chat, shortcut: <Kbd>Ctrl J</Kbd>, run: noop },
  { id: 'mousse', group: 'agents', label: 'Mousse', detail: 'waiting for your reply', icon: <Tim name="mousse" state="waiting" size={24} />, waiting: true, run: noop },
  { id: 'charter', group: 'conversations', label: 'Review the charter v2', detail: 'Indigo · yesterday', icon: icons.chat, run: noop },
  { id: 'theme', group: 'actions', label: 'Switch to the light theme (indigo sky)', icon: icons.moon, run: noop },
  { id: 'board', group: 'pages', label: 'Board · Prune Studio', icon: icons.board, recent: true, run: noop },
  { id: 'home', group: 'pages', label: 'Home', icon: icons.home, recent: true, run: noop },
];

const tabViews = [
  { value: 'chat', label: 'Conversations', content: 'Your conversations with the team' },
  { value: 'decisions', label: 'Decisions', count: <Count value={2} attention />, content: 'Two decisions wait for you' },
  { value: 'projects', label: 'Projects', content: 'Prune Studio · Moss Garden' },
  { value: 'automations', label: 'Automations', disabledReason: 'Nothing scheduled', content: null },
].map(view => ({ ...view, content: <p style={{ padding: '12px 12px 0', fontSize: 13, color: 'var(--kit-muted-foreground)' }}>{view.content}</p> }));

function NewTim({ onClose, onDone, ...props }: { onClose: () => void; onDone: () => void } & Partial<React.ComponentProps<typeof Dialog>>) {
  const [name, write] = React.useState('Prune');
  const [role, choose] = React.useState('Review');
  return <Dialog variant="creation" title="New TIM" open action={'Create ' + (name || 'the TIM')} onOpenChange={onClose} onAction={onDone} {...props}
    scene={<HorizonScene variant="create" agents={[{ name: name || '…', state: 'idle', face: timFace('prune') }]} />}>
    <Input label="Name" name="name" required value={name} onChange={event => write(event.target.value)} />
    <Select label="Role" name="role" value={role} onValueChange={choose} options={options('Review', 'Design', 'Writing')} />
  </Dialog>;
}

export const overlays: Record<string, Example> = {
  Dialog({ report }) {
    const [mode, show] = React.useState<'confirm' | 'alert' | 'creation'>();
    const [saving, save] = React.useState(false);
    const close = () => { show(undefined); save(false); };
    const done = (text: string) => () => { report(text); close(); };
    const archive = { title: 'Archive the conversation with Indigo?', action: 'Archive',
      description: 'It leaves your current conversations. You can find it again in the archives, with its files and its history.' };
    const remove = { variant: 'alert', icon: icons.trash, title: 'Delete the Prune Studio project?', action: 'Delete the project',
      description: 'Its 14 conversations and their files will be erased. This cannot be undone.' } as const;
    return <>
      <Row label="Open one">
        <Button onClick={() => show('confirm')}>Archive…</Button><Button onClick={() => show('alert')}>Delete…</Button><Button onClick={() => show('creation')}>New TIM</Button>
        {mode === 'confirm' && <Dialog {...archive} open onOpenChange={close} onAction={done('Archived')} />}
        {mode === 'alert' && <Dialog {...remove} open busy={saving} onOpenChange={close} onAction={() => { save(true); setTimeout(done('Deleted'), 900); }} />}
        {mode === 'creation' && <NewTim onClose={close} onDone={done('Created')} />}
      </Row>
      <Row label="Variants"><Board min={440}>
        <State name="Confirm" note="what can be undone: primary, not danger"><Stage scrim height={340}><Dialog {...archive} inline open onOpenChange={noop} onAction={noop} /></Stage></State>
        <State name="Alert" note="what cannot be undone"><Stage scrim height={340}><Dialog {...remove} inline open onOpenChange={noop} onAction={noop} /></Stage></State>
        <State name="Creation" note="the name is written on the plate as you type"><Stage scrim><NewTim inline onClose={noop} onDone={noop} /></Stage></State>
        <State name="Form, with an error"><Stage scrim height={340}><Dialog inline open variant="form" title="Rename the project" action="Rename" error="A project already has this name."
          onOpenChange={noop} onAction={noop}><Input label="Name" name="project" defaultValue="Prune Studio" /></Dialog></Stage></State>
        <State name="Busy" note="the button keeps its width"><Stage scrim height={340}><Dialog {...archive} inline busy open onOpenChange={noop} onAction={noop} /></Stage></State>
      </Board></Row></>;
  },
  Sheet({ report }) {
    const [mode, show] = React.useState<'content' | 'tall' | 'over-keyboard'>();
    return <>
      <Row label="Open one · what you type stays when it closes">{(['content', 'tall', 'over-keyboard'] as const).map(variant =>
        <Button key={variant} onClick={() => show(variant)}>{variant}</Button>)}
        <Sheet title="Route" open={!!mode} variant={mode} onOpenChange={() => show(undefined)}
          actions={mode === 'tall' && <Button variant="primary" size="lg" onClick={() => { report('Saved'); show(undefined); }}>Save</Button>}>
          <Input label="Destination" defaultValue="Pine Lake" />
        </Sheet></Row>
      <Row label="What becomes a sheet on a phone"><Board min={340}>
        <State name="An alert" note="the action on top, Cancel under the thumb"><Foot><Sheet inline open header="title" title="Delete the Prune Studio project?" onOpenChange={noop}
          icon={<span style={{ display: 'grid', placeItems: 'center', width: 40, height: 40, borderRadius: 999, color: 'var(--kit-destructive)',
            background: 'color-mix(in srgb, var(--kit-destructive) var(--kit-status-tint), transparent)' }}>{icons.trash}</span>}
          actions={<><Button variant="danger" size="lg">Delete the project</Button><Button variant="ghost" size="lg">Cancel</Button></>}>
          <p style={{ fontSize: 14, fontWeight: 400, lineHeight: '21px', color: 'var(--kit-foreground-2)' }}>Its 14 conversations and their files will be erased. This cannot be undone.</p></Sheet></Foot></State>
        <State name="Content" note="title and close"><Foot><Sheet inline open title="Route" onOpenChange={noop}><Input label="Destination" defaultValue="Pine Lake" /></Sheet></Foot></State>
        <State name="With its action" note="full width, 44 high"><Foot><Sheet inline open title="Route" onOpenChange={noop}
          actions={<Button variant="primary" size="lg">Save</Button>}><Input label="Destination" defaultValue="Pine Lake" /></Sheet></Foot></State>
      </Board></Row></>;
  },
  Drawer({ report }) {
    const [mode, show] = React.useState<'modal' | 'non-modal'>();
    const field = (label: string, value: React.ReactNode) => <div style={{ display: 'grid', gap: 6, justifyItems: 'start' }}>
      <span style={{ fontSize: 12, color: 'var(--kit-muted-foreground)' }}>{label}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 500 }}>{value}</span></div>;
    const facts = <>{field('State', <StatusPill state="working" detail="12 min" />)}{field('TIM', <><Tim name="sable" state="working" size={24} />Sable</>)}{field('Project', 'Cannelle Studio')}</>;
    const foot = (close: () => void) => <><Button variant="ghost" onClick={close}>Cancel</Button><Button variant="primary" onClick={() => { report('Saved'); close(); }}>Save</Button></>;
    const close = () => show(undefined);
    return <>
      <Row label="Open one"><Button onClick={() => show('non-modal')}>Task details</Button><Button onClick={() => show('modal')}>Edit the task</Button>
        <Drawer title="Task details" open={mode === 'non-modal'} onOpenChange={close}>{facts}</Drawer>
        <Drawer title="Edit the task" variant="modal" open={mode === 'modal'} onOpenChange={close} actions={foot(close)}><Input label="Name" defaultValue="Cannelle Studio quote" />{facts}</Drawer></Row>
      <Row label="Variants"><Board min={400}>
        <State name="Beside the page" note="no scrim, Escape closes it"><Drawer inline open title="Task details" onOpenChange={noop}>{facts}</Drawer></State>
        <State name="With a form" note="modal: scrim, actions at the foot"><Stage scrim pad={8}><Drawer inline open variant="modal" title="Edit the task" onOpenChange={noop} actions={foot(noop)}>
          <Input label="Name" defaultValue="Cannelle Studio quote" />{facts}</Drawer></Stage></State>
      </Board></Row></>;
  },
  Popover() {
    const [times, setTimes] = React.useState(true);
    const [costs, setCosts] = React.useState(false);
    const body = <div style={{ display: 'grid', gap: 12, width: 240, maxWidth: '100%' }}>
      <Switch label="Show the times" checked={times} onCheckedChange={setTimes} /><Switch label="Show the costs" checked={costs} onCheckedChange={setCosts} /></div>;
    return <><Row label="Anchored to its button · a sheet on a phone">
      <Popover title="Display" trigger={<Button>Display</Button>}>{body}</Popover></Row>
      <Row label="Open"><Popover inline title="Display" trigger={<Button>Display</Button>}>{body}</Popover></Row></>;
  },
  Menu: ({ report }) => <>
    <Row label="Open one"><Menu title="Actions" groups={actions(report)} trigger={<Button>Actions</Button>} />
      <View report={report}>{groups => <Menu title="Show" groups={groups} trigger={<Button>Show</Button>} />}</View></Row>
    <Row label="Groups are set apart by space"><Board>
      <State name="Actions" note="shortcuts, submenu, danger"><Menu inline title="Actions" groups={actions(report)} trigger={<Button>Actions</Button>} /></State>
      <State name="Choices" note="title, tick, unavailable with its reason"><View report={report}>{groups => <Menu inline title="Show" groups={groups} trigger={<Button>Show</Button>} />}</View></State>
    </Board></Row></>,
  ContextMenu: ({ report }) => <Row label="Right-click or hold the note. The same actions are behind a button."><Board>
    <State name="On the note"><ContextMenu title="Note" groups={actions(report)} trigger={<Button icon={icons.pen} onClick={() => report('Note opened')}>Atlas.md</Button>} /></State>
    <State name="Open"><ContextMenu inline title="Note" groups={actions(report)} trigger={<Button icon={icons.pen}>Atlas.md</Button>} /></State>
  </Board></Row>,
  Tooltip: ({ report }) => {
    const again = <IconButton variant="secondary" icon={icons.redo} aria-label="Restart Indigo" onClick={() => report('Restarted')} />;
    return <Row label="After half a second, or at once with the keyboard"><Board min={200}>
      <State name="Hover or focus me"><div><Tooltip label="Restart Indigo" shortcut="Ctrl R">{again}</Tooltip></div></State>
      <State name="With a shortcut"><div><Tooltip inline label="Restart Indigo" shortcut="Ctrl R">{again}</Tooltip></div></State>
      <State name="Alone"><div><Tooltip inline label="New note"><IconButton variant="secondary" icon={plus} aria-label="New note" /></Tooltip></div></State>
    </Board></Row>;
  },
  Toast({ report }) {
    const [items, set] = React.useState<React.ComponentProps<typeof Toast>['items']>([]);
    const act = (label: string) => ({ label, onClick: () => report(label) });
    const kinds: React.ComponentProps<typeof Toast>['items'] = [
      { id: 'done', variant: 'done', title: 'Indigo finished “Review the charter”', detail: '12 min 04 s · €0.84', action: act('See the result') },
      { id: 'to-check', variant: 'to-check', title: 'Sable is waiting for your reply', detail: 'A question about the Cannelle Studio quote', action: act('Reply') },
      { id: 'error', variant: 'error', title: 'Message to Mousse not sent', detail: 'It is still in the field. The server does not answer.', action: act('Try again') },
      { id: 'neutral', variant: 'neutral', icon: icons.link, title: 'Link copied', action: act('Undo') },
    ];
    const names = ['Done', 'To check', 'Error', 'Neutral'];
    return <>
      <Row label="Send one · bottom right, three at most, the newest at the bottom">{kinds.map((item, i) =>
        <Button key={item.id} onClick={() => set(current => [...current.filter(other => other.id !== item.id), item])}>{names[i]}</Button>)}
        <Toast items={items} onDismiss={id => set(current => current.filter(item => item.id !== id))} /></Row>
      <Row label="Four kinds"><Board min={320}>{kinds.map((item, i) =>
        <State key={item.id} name={names[i]!} note={['leaves after 5 s', 'stays', 'stays until you close it', 'one line, leaves after 5 s'][i]}><Toast inline items={[item]} onDismiss={noop} /></State>)}</Board></Row></>;
  },
  CommandPalette() {
    const [open, show] = React.useState(false);
    const still = { open: true, inline: true, shortcut: false, onOpenChange: noop, results: found };
    return <>
      <Row label="Open it · arrows, Enter, Tab for the actions of a result"><Button icon={search} onClick={() => show(true)}>Search</Button>
        <CommandPalette open={open} onOpenChange={show} shortcut={false} results={found} /></Row>
      <Row label="States"><Board min={440}>
        <State name="Results" note="the letters found are heavier, never coloured"><CommandPalette {...still} defaultQuery="ind" /></State>
        <State name="Empty" note="what you opened last and what waits for you"><CommandPalette {...still} /></State>
        <State name="No result"><CommandPalette {...still} defaultQuery="zzq" /></State>
        <State name="Loading" note="pages and TIMs at once, conversations after 300 ms"><CommandPalette {...still} results={[]} loading defaultQuery="charter" /></State>
      </Board></Row></>;
  },
  Island({ report }) {
    const tools = <><IconButton size="sm" icon={icons.open} aria-label="Open on its own" onClick={() => report('Opened')} /><IconButton size="sm" icon={icons.more} aria-label="More" onClick={() => report('More')} /></>;
    const line = (tim: React.ComponentProps<typeof Tim>['name'], title: string, detail: string) => <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 48, fontSize: 13 }}>
      <Tim name={tim} state="working" size={32} /><span style={{ minWidth: 0 }}><b style={{ display: 'block', fontWeight: 600 }}>{title}</b>
        <span style={{ fontSize: 12, color: 'var(--kit-muted-foreground)' }}>{detail}</span></span></div>;
    const card = <DecisionCard name="Mousse" head={<Tim name="mousse" state="waiting" size={32} />} time="2 min ago" question="The plan touches 14 files. Do I apply it as is?"
      primary="Apply the plan" secondary="Ask for a change" onAnswer={report} />;
    return <>
      <Row label="On a page · space and contrast separate, never a line"><Stack><IslandWorkspace>
        <Island title="Waiting for you" header={<Count value={2} attention />} actions="oldest first" variant="wide">{card}</Island>
        <Island title="In progress" header={<Count value={2} />}>{line('indigo', 'API v2 tests', 'Indigo · Atlas')}{line('prune', 'API v2 docs', 'Prune · Atlas')}</Island>
        <Island title="Indigo" header={<StatusDot state="working" />}>{line('indigo', 'Review the charter', '2 tasks out of 3 are done')}</Island>
      </IslandWorkspace></Stack></Row>
      <Row label="Side by side · a header of 32, small actions"><Stack><IslandWorkspace>
        <Island compact title="Indigo · Review the charter" actions={tools}><ToolCard name="Read" icon={icons.folder} argument="topbar.tsx" variant="done" duration="12 ms" output="214 lines" /></Island>
        <Island variant="narrow" title="Activity" actions={tools}>{line('cannelle', 'Cannelle is blocked', 'The deployment needs a secret')}</Island>
      </IslandWorkspace></Stack></Row></>;
  },
  TopBar: ({ report }) => <><Row label="Expert · the logo, the TIMs, then search, quotas, mode and you"><Stack><Bar expert report={report} /></Stack></Row>
    <Row label="Basic · the TIMs stand on the Home scene instead"><Stack><Bar expert={false} report={report} /></Stack></Row></>,
  VerticalNav({ report, phone }) {
    const [open, show] = React.useState(false);
    const { wire: _wire, ...nav } = usePages(report, () => show(false));
    const frame = { flex: 'none', borderRadius: 'var(--kit-radius-card)', overflow: 'hidden' };
    return <>
      <Row label="On a computer"><Board min={240}>
        <State name="Pinned" note="Basic, 224 wide, a rail below 1024"><div style={{ display: 'flex' }}><VerticalNav {...nav} className="flex" style={frame} /></div></State>
        <State name="Rail" note="Expert, 56 wide: a count becomes a dot"><div style={{ display: 'flex' }}><VerticalNav {...nav} variant="rail" className="flex" style={{ ...frame, width: 56 }} /></div></State>
      </Board></Row>
      <Row label="On a phone"><Board min={320}>
        <State name="Bottom bar" note="the three places of the day"><VerticalNav {...nav} variant="bottom-bar" aria-label="Places" style={{ ...frame, position: 'static', display: 'flex', maxWidth: phone ? undefined : 390 }} /></State>
        <State name="Drawer" note="the rest, behind Menu"><div><Button icon={icons.menu} onClick={() => show(true)}>Menu</Button></div>
          <VerticalNav {...nav} variant="drawer" open={open} onOpenChange={show} /></State>
      </Board></Row></>;
  },
  NavItem({ report }) {
    const { wire } = usePages(report);
    const [home, waiting, chat, , , , news] = basic.map(wire);
    const entry = (item: typeof home, variant?: 'rail' | 'bottom-bar') => {
      const { bottom: _bottom, ...rest } = item as typeof item & { bottom?: number };
      return <On fill="chrome" pad={8} style={{ width: variant ? 'max-content' : undefined }}><NavItem {...rest!} variant={variant} /></On>;
    };
    return <><Row label="Pinned"><Board min={200}>
      <State name="Open page" note="surface and weight, not the accent">{entry(home!)}</State>
      <State name="Rest" note="hover it">{entry(chat!)}</State>
      <State name="Something waits">{entry(waiting!)}</State>
      <State name="Neutral count">{entry(news!)}</State>
    </Board></Row>
    <Row label="Rail and bottom bar"><Board min={120}>
      <State name="Open page">{entry(home!, 'rail')}</State><State name="Rest">{entry(chat!, 'rail')}</State><State name="Something waits">{entry(waiting!, 'rail')}</State>
      <State name="Open page">{entry(home!, 'bottom-bar')}</State><State name="Something waits">{entry(waiting!, 'bottom-bar')}</State>
    </Board></Row></>;
  },
  Tabs: () => <Row label="One light per group · the last one is unavailable, with its reason"><Stack><Tabs label="Workspace" tabs={tabViews} /></Stack></Row>,
  Logo: () => {
    const logo = (props: Partial<React.ComponentProps<typeof Logo>>) => <Logo href="#gallery" onClick={event => event.preventDefault()} {...props} />;
    const stage = (content: React.ReactNode, fill = 'chrome', height = 96) => <On fill={fill} style={{ display: 'grid', placeItems: 'center', minHeight: height, overflow: 'hidden' }}>{content}</On>;
    return <>
      <Row label="Hover or focus the T: the word unveils"><Board min={320}>
        <State name="The T" note="alone in the bar, its clear space is 0.6 of its height">{stage(logo({ size: 56, style: { width: 156 } }), 'chrome', 200)}</State>
        <State name="The word" note="drawn, never set in a font">{stage(logo({ variant: 'full', size: 40 }), 'chrome', 200)}</State>
      </Board></Row>
      <Row label="Smallest sizes, at their real scale"><Board min={150}>
        <State name="T, 14" note="smallest">{stage(logo({ size: 14 }))}</State><State name="T, 20" note="in the bar">{stage(logo({}))}</State>
        <State name="Word, 16" note="smallest">{stage(logo({ variant: 'full', size: 16 }))}</State><State name="Word, 20" note="on hover">{stage(logo({ variant: 'full' }))}</State>
      </Board></Row>
      <Row label="Versions · the colour follows the theme, never a TIM's state"><Board min={200}>
        <State name="Dark"><div data-kit-theme="dark">{stage(logo({ variant: 'full', size: 18 }))}</div></State>
        <State name="Light"><div data-kit-theme="light">{stage(logo({ variant: 'full', size: 18 }))}</div></State>
        <State name="On the scene"><div data-kit-theme="dark"><On fill="chrome" style={{ display: 'grid', placeItems: 'center', minHeight: 96, backgroundImage: 'var(--kit-scene-glows), var(--kit-scene-base)' }}>
          {logo({ variant: 'scene', word: true, size: 18, style: { color: 'var(--kit-foreground)' } })}</On></div></State>
        <State name="Monochrome" note="print"><div data-kit-theme="light"><On fill="chrome" style={{ display: 'grid', placeItems: 'center', minHeight: 96, background: 'white' }}>
          {logo({ variant: 'monochrome', word: true, size: 18 })}</On></div></State>
      </Board></Row></>;
  },
};
