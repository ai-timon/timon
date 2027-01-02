import React from 'react';
import {
  KitAgentHead as AgentHead,
  KitAgentTab as AgentTab,
  KitAgentWheel as AgentWheel,
  KitHomeAgents as HomeAgents,
  KitWorkspaceDetails as WorkspaceDetails,
  KitKanbanColumn as KanbanColumn,
  KitKanbanCard as KanbanCard,
  KitQuotaRings as QuotaRings,
  KitQuotaPanel as QuotaPanel,
  KitHorizonScene as HorizonScene,
  KitScenePlaque as ScenePlaque,
  KitBrainPage as BrainPage,
  KitAgentTabList as AgentTabList,
  KitButton as Button,
  KitCount as Count,
  KitPillTabs as PillTabs,
  KitStatusDot as StatusDot,
  KitSheet as Sheet,
  KitDecisionCard as DecisionCard,
  KitSwitch as Switch,
  KitTag as Tag
} from '@timon/ui';
import { TIMS, timFace } from './mascots';
import { Icon, Row, Stack, agents, options, plus, star, states, type Example } from './shared';
import { Columns, Line, Note, Show, Surface } from './specimen';
import { dreams, NOW, rules, vault } from './vault';

type Agent = React.ComponentProps<typeof AgentTab>['agent'];
const [sable, indigo, moss, plum, maple] = agents as [Agent, Agent, Agent, Agent, Agent];
const alex: Agent = { name: 'Alex', state: 'idle', face: timFace('alex') };
/** Twelve TIMs, more than any bar shows at once. The last six have no picture: an initial stands in. */
const team: Agent[] = [sable, indigo, moss, plum, maple, alex,
  ...['Hazel', 'Reed', 'Clover', 'Juniper', 'Wren', 'Basil'].map((name, i) => ({ name, state: states[(i * 2 + 2) % 5]! }))];
const allNames = team.map(agent => agent.name).join(' · ');
/** The outer ring of the wheel: any group of TIMs, with or without an icon and a colour of its own. */
const projects: React.ComponentProps<typeof AgentWheel>['projects'] = [
  { id: 'waiting', name: 'Waiting for you', color: 'var(--kit-warning)', icon: <Icon path="M12 8v5M12 16.5v.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />, agents: [{ ...indigo, detail: 'Do I keep the 16 px margin?' }] },
  { id: 'hand', name: 'At hand', icon: star, agents: team },
  { id: 'shop', name: 'Shop', color: '#3b82f6', agents: [{ ...sable, detail: 'Reads the product sheets' }, moss] },
  { id: 'trip', name: 'A long way around the lake', color: 'var(--kit-tag-teal-ink)', agents: team.slice(3, 9) },
  { id: 'podcast', name: 'Podcast', color: '#db2777', agents: [] },
  { id: 'garden', name: 'Garden', color: 'var(--kit-tag-violet-ink)', icon: plus, agents: [maple, alex] },
];
const title = (name: string) => name[0]!.toUpperCase() + name.slice(1);
const portrait = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">'
  + '<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#f8cda3"/><stop offset="1" stop-color="#6e3a27"/></linearGradient></defs>'
  + '<path fill="url(#g)" d="M0 0h48v48H0z"/><circle cx="24" cy="20" r="8" fill="#fff3e6"/><path fill="#fff3e6" d="M8 48c0-11 7-17 16-17s16 6 16 17z"/></svg>');
const kinds = [
  { name: 'Indigo', ...timFace('indigo') }, { name: 'Zoe', variant: 'image' as const, src: portrait },
  { name: 'Fox', variant: 'emoji' as const, emoji: '🦊' }, { name: 'Alex' },
];
const looks = [
  { shape: 'squircle', color: '#b8743d', eyes: 'pill', acc: 'none' }, { shape: 'tri', color: '#f2efe9', eyes: 'happy', acc: 'telescope' },
  { shape: 'gem', color: '#ff8a2a', eyes: 'big', acc: 'pen' }, { shape: 'round', color: '#3fa9ff', eyes: 'pill', acc: 'none' },
  { shape: 'cloud', color: '#7ed957', eyes: 'happy', acc: 'gardener' }, { shape: 'hex', color: '#a35bff', eyes: 'wink', acc: 'brush' },
] as const;
const surfaces = ['chrome', 'surface-sunken', 'surface-0', 'surface-1', 'surface-3', 'surface-4'];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const history = (...values: (number | null)[]) => values.map((used, i) => ({ day: DAYS[i]!, used }));
const birch = { name: 'Birch', mark: star, fiveHours: { used: 32, reset: '14:30' }, sevenDays: { used: 74, reset: 'Mon 09:00' }, history: history(25, 16, 44, null, 46, 60, 74) };
const lime = { name: 'Lime', mark: plus, fiveHours: { used: 12, reset: '16:00' }, sevenDays: { used: 41, reset: 'Thu 08:00' }, history: history(8, 14, 18, 22, 30, 33, 41) };
const coral = { name: 'Coral', mark: 'C', fiveHours: { used: 58, reset: '15:10' }, sevenDays: { used: 22, reset: 'Sat 22:00' }, history: history(30, 28, 12, 9, 17, 40, 58) };
const fern = { name: 'Fern', mark: 'F', note: 'Not connected. Sign in to see its limits.' };
const others = ['Dune', 'Slate', 'Opal'].map((name, i) => ({ name, mark: name[0], fiveHours: { used: 20 + i * 30 }, sevenDays: { used: 10 + i * 12 } }));
const readings = [
  { word: 'Calm, below 70%', provider: lime }, { word: 'Soon full, from 70%', provider: birch },
  { word: 'Almost full, from 90%', provider: { ...coral, fiveHours: { used: 94 } } },
  { word: 'Limit reached', provider: { ...coral, fiveHours: { used: 100, reset: '14:30' }, sevenDays: { used: 100 } } },
  { word: 'No reading yet', provider: fern },
];

const task = { title: 'Prepare the Maple Works quote', agent: sable, duration: '12 min' };
const clock = <Icon path="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />;
const TAGS = { teal: 'Quote', azure: 'Notes', violet: 'Design', sand: 'Docs', rose: 'Urgent' };
const cards: { state: React.ComponentProps<typeof KanbanCard>['state']; title: string; tags: (keyof typeof TAGS)[]; agent: Agent; duration: React.ReactNode; detail?: string }[] = [
  { state: 'rest', title: 'Sort the meeting notes', tags: ['azure'], agent: moss, duration: <>{clock}~ 20 min</> },
  { state: 'working', title: 'Prepare the Maple Works quote', tags: ['teal'], agent: sable, duration: '12 min' },
  { state: 'dependency', title: 'Publish the style guide', tags: ['violet', 'sand'], agent: indigo, duration: <>{clock}~ 5 min</> },
  { state: 'permission', title: 'Send the quarterly report', tags: ['rose'], agent: moss, duration: '3 min', detail: 'Send an email' },
  { state: 'interrupted', title: 'File the November screenshots', tags: ['sand'], agent: maple, duration: '8 min' },
  { state: 'blocked', title: 'Update the dark theme', tags: ['violet'], agent: plum, duration: '2 min', detail: 'Missing colour file' },
  { state: 'scheduled', title: 'Weekly backup', tags: ['azure'], agent: alex, duration: <>{clock}~ 10 min</>, detail: '02:00' },
];
const card = (index: number, extra: object = {}) => {
  const { tags, ...rest } = cards[index]!;
  return <KanbanCard key={rest.title} {...rest} {...extra} kind={tags.map(family => <Tag key={family} family={family} label={TAGS[family]} />)} />;
};
const count = (value: number) => <Count value={value} />;

const members = [
  { agent: indigo, task: 'Check the figures', duration: '4 min' }, { agent: moss, task: 'Find last year’s quote', duration: '2 min' },
  { agent: plum, task: 'Lay out the cover', duration: '1 min' },
];
const files = [{ path: 'quotes/maple-works.md', added: 84, removed: 12 }, { path: 'quotes/prices.csv', added: 9, removed: 3 },
  { path: 'assets/cover.svg', added: 41, removed: 0 }];

export const product: Record<string, Example> = {
  AgentHead: () => <>
    <Row label="Mascot · image · emoji · initial">{[50, 34, 25].map(size =>
      <div key={size} style={{ display: 'flex', alignItems: 'center', gap: 12, marginInlineEnd: 24 }}>{kinds.map(kind =>
        <AgentHead key={kind.name} {...kind} aria-label={kind.name} size={size} />)}</div>)}
      <AgentHead {...timFace('cannelle')} name="Cannelle" size={50} unread aria-label="Cannelle, new reply" /></Row>
    <Row label="Large rendering">{TIMS.map(tim =>
      <AgentHead key={tim} {...timFace(tim, 'idle', true)} name={title(tim)} aria-label={title(tim)} size={128} />)}</Row>
    <Row label="States">{TIMS.map(tim => <div key={tim} style={{ display: 'flex', gap: 8, marginInlineEnd: 16 }}>{states.map(state =>
      <AgentHead key={state} {...timFace(tim, state)} name={title(tim)} aria-label={title(tim) + ', ' + state} size={40} />)}</div>)}</Row>
    <Row label="Every size, 16 to 96">{[16, 20, 24, 32, 36, 48, 64, 96].map(size =>
      <AgentHead key={size} {...timFace('sable', 'idle', size > 64)} name="Sable" size={size} />)}</Row>
    <Row label="Every surface">{surfaces.map(surface => <div key={surface} style={{ display: 'flex', gap: 8, padding: 12, borderRadius: 14,
      background: 'var(--kit-' + surface + ')' }}>{TIMS.map(tim => <AgentHead key={tim} {...timFace(tim)} name={title(tim)} size={36} />)}</div>)}</Row>
    <Row label="Your own look, drawn by Timon in 3D or 2D">{looks.map((look, i) =>
      <AgentHead key={look.shape} name={title(TIMS[i]!)} variant="mascot" look={look} state={states[i % 5]} size={96} />)}</Row>
  </>,
  AgentTab({ report }) {
    const [chosen, choose] = React.useState('Sable');
    const [busy, open] = React.useState('Sable');
    const tab = (agent: Agent, extra: object = {}) => ({ agent, selected: chosen === agent.name, onClick: () => choose(agent.name), ...extra });
    return <>
      <Row label="In the bar: the open tab carries the light"><Stack><Surface on="frame" pad={4}><AgentTabList aria-label="Open TIMs" onShowAll={() => report(allNames)}
        tabs={[tab(sable, { duration: '3 min' }), tab(indigo, { waiting: 2 }), tab(moss), tab(plum), tab(maple)]} /></Surface></Stack></Row>
      <Row label="Capsules: a team shares one surface"><Stack><Surface on="frame" pad={4}><AgentTabList aria-label="Teams" onShowAll={() => report(allNames)}
        tabs={[tab(sable, { capsule: 'maple', duration: '12 min' }), tab(indigo, { capsule: 'maple' }), tab(moss, { capsule: 'maple' }), tab(plum), tab(maple)]} /></Surface></Stack></Row>
      <Row label="Twelve TIMs: the row scrolls, the count opens the list"><Stack><Surface on="frame" pad={4}><AgentTabList aria-label="Everyone" onShowAll={() => report(allNames)}
        tabs={team.map(agent => ({ agent, selected: busy === agent.name, onClick: () => open(agent.name) }))} /></Surface></Stack></Row>
      <Row label="Other layouts for a team"><Stack><Surface on="frame"><Line gap={28}>{(['stacked', 'state-dots', 'two-rows', 'team'] as const).map(variant =>
        <Show key={variant} note={{ stacked: 'Stacked heads', 'state-dots': 'State dots', 'two-rows': 'Two rows', team: 'Team menu' }[variant]}>
          <div style={{ paddingBottom: 12 }}><AgentTab variant={variant} group={[sable, indigo, moss]} agent={sable} duration="3 min" selected onClick={() => report(variant)} /></div></Show>)}</Line></Surface></Stack></Row>
      <Row label="States"><Stack><Surface on="frame"><Line gap={20}>
        {(['hover', 'press', 'focus'] as const).map(as => <Show key={as} as={as} note={{ hover: 'Hover', press: 'Pressed', focus: 'Keyboard focus' }[as]}><AgentTab agent={moss} tabIndex={0} /></Show>)}
        <Show note="Dragged"><AgentTab agent={plum} dragged /></Show><Show note="Unavailable"><AgentTab agent={maple} aria-disabled /></Show>
      </Line></Surface></Stack></Row>
    </>;
  },
  AgentWheel({ report }) {
    const [left, change] = React.useState(false);
    const [few, limit] = React.useState(false);
    const [rings, turn] = React.useState(true);
    const [chosen, choose] = React.useState(sable.name);
    return <Row label="Open the wheel in the bottom corner"><Stack>
      <Switch label="Two rings: the projects around their TIMs" checked={rings} onCheckedChange={turn} />
      <Switch label="Left hand" checked={left} onCheckedChange={change} />
      {!rings && <Switch label="Three TIMs: no “All”" checked={few} onCheckedChange={limit} />}
      <Note>Chosen: {chosen}</Note>
      <AgentWheel key={String(rings)} agents={few && !rings ? team.slice(0, 3) : team} chosen={chosen} variant={left ? 'left-handed' : 'right-handed'}
        {...rings && { projects, project: 'hand', onNew: (id: string) => report('New TIM: ' + id), onMenu: (agent: Agent) => report('Menu: ' + agent.name) }}
        onChoose={(agent: Agent) => { choose(agent.name); report(agent.name); }} onShowAll={() => report(allNames)} /></Stack></Row>;
  },
  HomeAgents({ report }) {
    const [answer, set] = React.useState('');
    const actions = { onChoose: (agent: Agent) => report(agent.name), onShowAll: () => report(allNames) };
    return <><Row label="Twelve TIMs, two waiting for you"><Stack><HomeAgents agents={team} {...actions} waiting={[
      { agent: indigo, detail: 'Do I keep the 16 px margin, or go up to 20?' }, { agent: plum, detail: 'The colour file is missing' }]} /></Stack></Row>
      <Row label="With an answer in place"><Stack><HomeAgents agents={team.slice(0, 5)} {...actions}
        waitingCards={!answer && <DecisionCard name="Indigo" question="Trace the lake shore?" primary="Trace" secondary="Skip" onAnswer={set} />} /></Stack></Row>
      <Row label="Nothing waiting"><Stack><HomeAgents agents={team.slice(1, 5)} {...actions} /></Stack></Row></>;
  },
  WorkspaceDetails({ phone, report }) {
    const [state, set] = React.useState<string>();
    const close = () => set(undefined);
    const shared = { onClose: close, members: members.map(member => ({ ...member, onOpen: () => report(member.agent.name) })), fileCount: 7, onSeeAll: () => report('7 files'),
      files: files.map(file => ({ ...file, onPreview: () => report(file.path) })) };
    const examples: Record<'Running' | 'Blocked' | 'Done' | 'Empty', React.ComponentProps<typeof WorkspaceDetails>> = {
      Running: { ...shared, task: { ...task, state: 'running', step: 3, total: 5 } },
      Blocked: { ...shared, members: [], task: { ...task, agent: plum, state: 'blocked', cause: 'the price list is missing', resolution: <Button size="sm" onClick={() => report('Add the file')}>Add the file</Button> } },
      Done: { ...shared, members: [], task: { ...task, agent: moss, state: 'done', completedAt: '10:24' } },
      Empty: { onClose: close, task: null },
    };
    const names = Object.keys(examples) as (keyof typeof examples)[];
    if (phone) return <Row label="In a sheet">{names.map(name => <Button key={name} onClick={() => set(name)}>{name}</Button>)}
      {names.map(name => state === name && <Sheet key={name} open title="Details" onOpenChange={close}><WorkspaceDetails variant="sheet" {...examples[name]} /></Sheet>)}</Row>;
    return <Row label="Beside the conversation"><Columns min={400}>{names.map(name => <Show key={name} note={name} fill><WorkspaceDetails {...examples[name]} /></Show>)}</Columns></Row>;
  },
  KanbanColumn({ phone }) {
    const [column, choose] = React.useState('To do');
    const columns = {
      'To do': { dot: 'idle', cards: [0, 2, 6] }, Running: { dot: 'working', cards: [1, 3] },
      Blocked: { dot: 'blocked', cards: [5, 4] }, Done: { dot: 'done', cards: [] },
    } as const;
    const names = Object.keys(columns) as (keyof typeof columns)[];
    const draw = (name: keyof typeof columns, extra: object = {}) => <KanbanColumn key={name} name={name} dot={<StatusDot state={columns[name].dot} />} count={count}
      empty={<p style={{ padding: '4px 8px 12px', fontSize: 12, color: 'var(--kit-faint-foreground)' }}>Nothing here yet.</p>} {...extra}>
      {columns[name].cards.map(index => card(index))}</KanbanColumn>;
    if (phone) return <Row label="One column at a time"><Stack>{names.map(name => name === column && draw(name, { variant: 'phone',
      tabs: <PillTabs aria-label="Column" phonePills options={options(...names)} value={column} onValueChange={choose} /> }))}</Stack></Row>;
    return <><Row label="A board"><Columns min={230}>{names.map(name => draw(name))}</Columns></Row>
      <Row label="A card is passing over"><Columns min={230}>{draw('Running', { dropTarget: true })}{draw('Done', { dropTarget: true })}</Columns></Row></>;
  },
  KanbanCard({ report }) {
    const [index, move] = React.useState(0);
    const actions = { graph: () => report('Graph'), merge: () => report('Merge'), open: () => report('Open'), stop: () => report('Stopped') };
    const notes = ['At rest', 'Running', 'Waiting for another task', 'Waiting for you', 'Interrupted', 'Blocked', 'Scheduled'];
    return <><Row label="Seven states"><Columns min={230}>{cards.map(({ state }, i) => <Show key={state} note={notes[i]} fill>{card(i)}</Show>)}</Columns></Row>
      <Row label="Handling a card"><Columns min={230}>
        <Show note="Actions, on hover or on the selected card" fill>{card(1, { actions })}</Show>
        <Show note="Dragged" fill>{card(0, { dragged: true })}</Show>
        <Show note={'Space, arrows, Space: now in ' + ['To do', 'Running', 'Done'][index]} fill>{card(3, { move: { columns: ['To do', 'Running', 'Done'], index, onMove: move } })}</Show>
      </Columns></Row></>;
  },
  QuotaRings({ phone }) {
    const [open, show] = React.useState(false);
    const all = [birch, lime, coral];
    const click = () => show(!open);
    return <><Row label="In the bar">{[[birch], all, [...all, fern], [...all, fern, ...others]].map(providers =>
      <Show key={providers.length} note={providers.length === 1 ? 'One provider' : providers.length + ' providers'}><Surface on="frame" pad={4}><QuotaRings providers={providers} onClick={click} /></Surface></Show>)}
      <Show note="Overlapping"><Surface on="frame" pad={4}><QuotaRings providers={all} variant="overlapped" onClick={click} /></Surface></Show>
      {open && (phone ? <Sheet open title="Quotas" onOpenChange={show}><QuotaPanel providers={[...all, fern]} variant="sheet" /></Sheet> :
        <QuotaPanel providers={[...all, fern]} onClose={() => show(false)} />)}</Row>
      <Row label="Five hours outside, seven days inside">{readings.map(({ word, provider }) =>
        <Show key={word} note={word}><QuotaRings providers={[provider]} /></Show>)}</Row></>;
  },
  QuotaPanel({ report }) {
    const props = { providers: [birch, lime, coral, fern], onRefresh: () => report('Refreshed') };
    return <><Row label="Opened from the bar · narrow tile"><Line gap={24}><QuotaPanel {...props} onClose={() => report('Closed')} />
      <div style={{ width: 232, maxWidth: '100%' }}><QuotaPanel {...props} variant="narrow-tile" /></div></Line></Row>
      <Row label="Wide tile · measured providers two by two, one with nothing to draw on a full line"><Stack><QuotaPanel {...props} variant="wide-tile" /></Stack></Row></>;
  },
  HorizonScene({ phone, report }) {
    const [view, look] = React.useState('List');
    const shared = { greeting: { hour: 9, name: 'Alex' }, onChoose: (agent: Agent) => report(agent.name), onShowAll: () => report(allNames) };
    return <>
      <Show note="Home" fill><HorizonScene agents={team} dawn {...shared} /></Show>
      <Show note="A working screen" fill><HorizonScene variant="cockpit" heading={{ title: 'Tasks', detail: 'Monday, December 28' }}
        views={<PillTabs aria-label="View" phonePills={phone} options={options('List', 'Board')} value={view} onValueChange={look} />}>
        <ScenePlaque variant="figure" figure={4} dot={<Dot state="working" />}>Running</ScenePlaque>
        <ScenePlaque variant="figure" figure={2} dot={<Dot state="waiting" />}>Waiting</ScenePlaque>
        <ScenePlaque variant="figure" figure={1} dot={<Dot state="blocked" />}>Blocked</ScenePlaque>
      </HorizonScene></Show>
      <Show note="Creating a TIM" fill><HorizonScene variant="create" agents={[alex]} /></Show>
      <Show note="Without the scenery: reduced transparency, more contrast" fill><HorizonScene variant="flat" agents={team.slice(0, 5)} {...shared} /></Show>
    </>;
  },
  ScenePlaque: () => <>
    <Row label="Under a TIM: its name, then its state on a wide screen">{([['Sable', 'working', 'Working'], ['Indigo', 'waiting', 'Waiting'], ['Moss', 'done', 'Done'], ['Plum', 'blocked', 'Blocked'], ['Maple', 'idle', 'Idle']] as const).map(([name, state, word]) =>
      <ScenePlaque key={name} state={word} dot={<Dot state={state} />}>{name}</ScenePlaque>)}<ScenePlaque>Alex</ScenePlaque></Row>
    <Row label="A figure on the horizon"><ScenePlaque variant="figure" figure={4} dot={<Dot state="working" />}>Running</ScenePlaque>
      <ScenePlaque variant="figure" figure={2} dot={<Dot state="waiting" />}>Waiting</ScenePlaque><ScenePlaque variant="figure" figure={28}>Notes</ScenePlaque></Row>
  </>,
  BrainPage({ report }) {
    const [size, resize] = React.useState('200');
    const [handled, handle] = React.useState<string[]>([]);
    const notes = React.useMemo(() => size === '0' ? [] : vault(Number(size)), [size]);
    const empty = !notes.length;
    return <>
      <Line><Note>Notes in the vault</Note><PillTabs size="sm" aria-label="Notes in the vault" options={options('0', '10', '200', '2000')} value={size} onValueChange={resize} /></Line>
      <BrainPage now={NOW} notes={notes} rules={empty ? [] : rules} dreams={empty ? [] : dreams.filter(dream => !handled.includes(dream.id))} dreamsAt="03:00"
        onDecision={(id: string, action: string) => { handle([...handled, id]); report(action); }} onOpenNote={(note: { title: string }) => report(note.title)}
        renderSheet={({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) =>
          <Sheet title={title} open onOpenChange={onClose}>{children}</Sheet>} />
    </>;
  },
};

/** The colour of a state, without its word: the plaque already says it. */
function Dot({ state }: { state: typeof states[number] }) {
  return <span style={{ width: 6, height: 6, borderRadius: 999, background: `var(--kit-state-${state})` }} />;
}
