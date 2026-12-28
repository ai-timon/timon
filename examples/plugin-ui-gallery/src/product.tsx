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
import { Row, Stack, agents, sable, star, plus, type Example } from './shared';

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
const face = <svg viewBox="0 0 40 40" width="100%" aria-hidden="true">
  <rect x="2" y="6" width="36" height="28" rx="13" fill="var(--kit-primary)" />
  <path d="M14 18v5m12-5v5" stroke="var(--kit-primary-foreground)" strokeWidth="4" strokeLinecap="round" />
</svg>;

export const product: Record<string, Example> = {
  AgentHead: () => <><Row label="Initials">{agents.map((agent, i) =>
    <AgentHead key={agent.name} {...agent} aria-label={agent.name} size={[24, 32, 40, 48, 64][i]} />)}</Row>
    <Row label="Mascot · flat fallback">{[32, 64, 128].map(size =>
      <AgentHead key={size} name="Indigo" variant="mascot" size={size} flat={face} />)}</Row></>,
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
