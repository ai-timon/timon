import React, { useState } from 'react';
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
  KitStatusDot as StatusDot,
  KitSheet as Sheet,
  KitDecisionCard as DecisionCard,
  KitSwitch as Switch,
  KitTag as Tag,
  KitDrawer as Drawer
} from '@timon/ui';
import { TIMS, timFace } from './mascots';
import { Row, Stack, agents, sable, star, states, plus, type Example } from './shared';

const providers = [
  { name: 'Birch', mark: star, fiveHours: { used: 32 }, sevenDays: { used: 74 },
    history: [25, 16, 44, null, 46, 60, 74].map((used, i) => ({ day: 'Day ' + (i + 1), used })) },
  { name: 'Lime', mark: plus, fiveHours: { used: 94 }, sevenDays: { used: 100, reset: '14:30' } },
  { name: 'Coral', mark: 'C', fiveHours: { used: null } },
];
const task = { title: 'Trace the cedar trail', agent: sable, duration: '3 min' };
const kind = <Tag family="teal" label="Map" />;
const details = {
  rest: undefined, working: 'Reading Routes.md', dependency: 'The survey', permission: 'git status',
  interrupted: 'The session closed', blocked: 'Missing contour file', scheduled: '14:30',
};
const notes = ['Atlas', 'Cedar', 'Lake', 'Trail', 'Ridge', 'Camp', 'Forest', 'Sky', 'Cloud', 'Harbor'].map((title, i, all) => ({
  title, folder: i % 2 ? 'Routes' : 'Places', path: title + '.md', body: 'Field notes · ' + title,
  links: [all[(i + 1) % all.length] + '.md', 'Atlas.md'],
}));
const allNames = agents.map(agent => agent.name).join(' · ');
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
    const [chosen, choose] = useState('Sable');
    return <><Row label="Select a TIM"><Stack><AgentTabList aria-label="Team" onShowAll={() => report(allNames)}
      tabs={agents.map(agent => ({ agent, selected: chosen === agent.name, onClick: () => choose(agent.name) }))} /></Stack></Row>
      <Row label="Layouts">{(['stacked', 'two-rows', 'state-dots', 'team'] as const).map(variant =>
        <AgentTab key={variant} variant={variant} group={agents} agent={sable} duration="3 min" waiting={2}
          selected={variant === 'team'} onClick={() => report(variant)} />)}</Row></>;
  },
  AgentWheel({ report }) {
    const [left, change] = useState(false);
    const [chosen, choose] = useState(sable.name);
    return <Row label="Open the wheel in the bottom corner"><Switch label="Left hand" checked={left} onCheckedChange={change} />
      <AgentWheel agents={agents} chosen={chosen} variant={left ? 'left-handed' : 'right-handed'}
        onChoose={agent => { choose(agent.name); report(agent.name); }} onShowAll={() => report(allNames)} />{chosen}</Row>;
  },
  HomeAgents({ report }) {
    const [answer, set] = useState('');
    return <Row label="Waiting for you · team"><Stack>
      <HomeAgents agents={[...agents, { name: 'Mint', state: 'idle' }]} onChoose={a => report(a.name)} onShowAll={() => report(allNames + ' · Mint')}
        waitingCards={!answer && <DecisionCard name="Indigo" question="Trace the lake shore?" primary="Trace" secondary="Skip" onAnswer={set} />} />
    </Stack></Row>;
  },
  WorkspaceDetails({ phone, report }) {
    const [state, set] = useState<'running' | 'done' | 'blocked' | 'empty'>();
    const close = () => set(undefined);
    const details = <WorkspaceDetails variant={phone ? 'sheet' : 'drawer'} onClose={close}
      task={state === 'running' ? { ...task, state, step: 2, total: 4 } :
        state === 'done' ? { ...task, state, completedAt: '10:24' } :
        state === 'blocked' ? { ...task, state, cause: 'No route', resolution: <Button onClick={() => set('running')}>Retry</Button> } : null}
      members={[{ agent: agents[1]!, task: 'Check the route', duration: '2 min', onOpen: () => report('Indigo') }]}
      files={[{ path: 'Trail.svg', added: 12, removed: 3, onPreview: () => report('Trail.svg') }]} />;
    return <Row label="Inspect a task">{(['running', 'blocked', 'done', 'empty'] as const).map(status =>
      <Button key={status} onClick={() => set(status)}>{status}</Button>)}
      {state && (phone ? <Sheet open title="Atlas" onOpenChange={close}>{details}</Sheet> :
        <Drawer open title="Atlas" onOpenChange={close}>{details}</Drawer>)}</Row>;
  },
  KanbanColumn({ phone }) {
    const [target, set] = useState(false);
    return <Row label="Filled · empty · drop target"><Stack>
      <Switch label="Highlight drop target" checked={target} onCheckedChange={set} />
      <KanbanColumn name="Atlas" dot={<StatusDot state="working" />} count={value => <Count value={value} />}
        dropTarget={target} variant={phone ? 'phone' : 'default'}>
        <KanbanCard {...task} kind={kind} state="working" />
      </KanbanColumn>
      <KanbanColumn name="Camp" dot={<StatusDot state="idle" />} count={value => <Count value={value} />} empty="No tasks" />
    </Stack></Row>;
  },
  KanbanCard: ({ report }) => <Row label="Task states"><Stack>
    {(Object.entries(details) as [keyof typeof details, string | undefined][]).map(([state, detail]) =>
      <KanbanCard key={state} {...task} state={state} kind={kind} detail={detail}
        actions={{ graph: () => report('Graph'), open: () => report('Atlas'), stop: () => report('Stopped') }} />)}
  </Stack></Row>,
  QuotaRings({ phone }) {
    const [open, show] = useState(false);
    return <Row label="Spaced · overlapping · details">
      {(['spaced', 'overlapped'] as const).map(variant => <QuotaRings key={variant} providers={providers} variant={variant} onClick={() => show(true)} />)}
      {open && (phone ? <Sheet open title="Atlas" onOpenChange={show}><QuotaPanel providers={providers} variant="sheet" /></Sheet> :
        <QuotaPanel providers={providers} onClose={() => show(false)} />)}
    </Row>;
  },
  QuotaPanel: ({ phone }) => <Row label="Measured · exhausted · unavailable"><Stack>
    <QuotaPanel providers={providers} variant={phone ? 'narrow-tile' : 'wide-tile'} /></Stack></Row>,
  HorizonScene: ({ report }) => <>{(['home', 'cockpit', 'create', 'flat'] as const).map(variant =>
    <HorizonScene key={variant} variant={variant} agents={agents} dawn={variant === 'home'}
      greeting={{ hour: 9, name: 'Alex' }} onChoose={agent => report(agent.name)} onShowAll={() => report(allNames)}>
      {variant === 'cockpit' && <ScenePlaque variant="figure" figure={12}>Tasks</ScenePlaque>}
    </HorizonScene>)}</>,
  ScenePlaque: () => <Row label="Name · status · figure"><ScenePlaque>Sable</ScenePlaque>
    <ScenePlaque state="Working">Moss</ScenePlaque><ScenePlaque variant="figure" figure={28}>Notes</ScenePlaque></Row>,
  BrainPage({ report }) {
    const [empty, clear] = useState(false);
    const [reviewed, review] = useState(false);
    return <Row label="Memory · seven graph styles · dreams"><Stack>
      <Switch label="Empty vault" checked={empty} onCheckedChange={clear} />
      <BrainPage now={100000} notes={empty ? [] : notes}
        rules={empty ? [] : [{ id: 'a', scope: 'project', type: 'preference', sentence: 'Use kilometers on the map.', date: 'May 8' }]}
        dreams={empty || reviewed ? [] : [{ id: 'b', kind: 'link', title: 'Connect the trail to the lake', sources: ['Trail.md', 'Lake.md'] }]}
        onDecision={(_, action) => { review(true); report(action); }} onOpenNote={note => report(note.title)}
        renderSheet={({ title, children, onClose }) => <Sheet title={title} open onOpenChange={onClose}>{children}</Sheet>} />
    </Stack></Row>;
  },
};
