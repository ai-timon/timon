import React from 'react';
import {
  KitStatusDot as StatusDot,
  KitStatusPill as StatusPill,
  KitTag as Tag,
  KitCount as Count,
  KitKbd as Kbd,
  KitAvatar as Avatar,
  KitProgress as Progress,
  KitSkeleton as Skeleton,
  KitStatePanel as StatePanel,
  KitTable as Table,
  KitListRow as ListRow,
  KitSettingsRow as SettingsRow,
  KitNotificationFeed as NotificationFeed,
  KitSwitch as Switch,
  KitSelect as Select,
  KitPillTabs as PillTabs,
  KitIconButton as IconButton,
  KitButton as Button,
  KitCheckbox as Checkbox
} from '@timon/ui';
import { Icon, Row, Stack, options, plus, sheet, states, type Example } from './shared';
import { Tim, type TimName } from './mascots';
import { Columns, Line, Note, Show, Surface } from './specimen';

const bell = <Icon path="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15ZM10 20.5a2 2 0 0 0 4 0" />;
const families = [['teal', 'API'], ['azure', 'Research'], ['violet', 'Design'], ['orchid', 'Writing'], ['rose', 'Urgent'], ['sand', 'Archive']] as const;

const tasks = [
  { id: 'charter', title: 'Review the style guide', tim: 'indigo', name: 'Indigo', project: 'Plum Studio', seconds: 1122, time: '18 min 42 s', cost: '$1.12', state: 'done' },
  { id: 'quote', title: 'Prepare the Maple Works quote', tim: 'sable', name: 'Sable', project: 'Maple Works', seconds: 724, time: '12 min 04 s', cost: '$0.84', state: 'working' },
  { id: 'notes', title: 'Sort the meeting notes', tim: 'mousse', name: 'Moss', project: 'Moss Garden', seconds: 391, time: '6 min 31 s', cost: '$0.37', state: 'waiting' },
  { id: 'tokens', title: 'Update the dark tokens', tim: 'indigo', name: 'Indigo', project: 'Plum Studio', seconds: 130, time: '2 min 10 s', cost: '$0.09', state: 'blocked' },
  { id: 'captures', title: 'File the November screenshots', tim: 'mousse', name: 'Moss', project: 'Moss Garden', seconds: 0, state: 'idle' },
] as const;

const conversations: { tim?: TimName; name: string; text: string; time: string; note: string; as?: 'hover' | 'press' | 'focus'; look?: 'selected' | 'unread' }[] = [
  { tim: 'indigo', name: 'Indigo', text: 'Style guide review · 3 sub-agents', time: '09:42', note: 'Rest' },
  { tim: 'sable', name: 'Sable', text: 'Maple Works quote', time: '09:38', note: 'Hover', as: 'hover' },
  { tim: 'mousse', name: 'Moss', text: 'Notes from Thursday’s meeting', time: '09:31', note: 'Pressed', as: 'press' },
  { name: 'Alex', text: 'Fine for Friday, I’ll read it again tonight', time: 'Yesterday', note: 'Selected', look: 'selected' },
  { tim: 'cannelle', name: 'Maple', text: 'Three files to check', time: 'Mon', note: 'Unread', look: 'unread' },
  { tim: 'prune', name: 'Plum', text: 'Quarterly report', time: 'Mon', note: 'Keyboard focus', as: 'focus' },
];

const notices = [
  { id: 'maple', tim: 'cannelle', title: 'Maple is blocked', detail: 'The deployment is waiting for a missing secret.', time: '16:44', unread: true, state: 'blocked' },
  { id: 'moss', tim: 'mousse', title: 'Moss needs your answer', detail: '“Do I keep the 16 margin, or go up to 20?”', time: '16:31', unread: true, state: 'waiting' },
  { id: 'indigo', tim: 'indigo', title: 'Indigo finished “Review the style guide”', detail: '6 remarks, none of them blocking.', time: '16:20', unread: false },
] as const;

export const display: Record<string, Example> = {
  StatusDot: () => <>
    <Row label="On the frame: the bar, the menu"><Surface on="frame"><Line gap={20}>
      {states.map(state => <StatusDot key={state} state={state} />)}</Line></Surface></Row>
    <Row label="Smaller, in an island"><Line gap={20}>{states.map(state => <StatusDot key={state} state={state} size="micro" />)}</Line></Row>
  </>,
  StatusPill: () => <>
    <Row label="In an island">{states.map(state => <StatusPill key={state} surface="island" state={state} />)}</Row>
    <Row label="On a card"><Surface><Line>{states.map(state => <StatusPill key={state} state={state} />)}</Line></Surface></Row>
    <Row label="With a detail"><StatusPill surface="island" state="working" detail="2 of 5" /><StatusPill surface="island" state="blocked" detail="Missing file" /></Row>
  </>,
  Tag() {
    const [pressed, press] = React.useState(false);
    const [removed, remove] = React.useState(false);
    return <><Row label="Six families, to sort">{families.map(([family, label]) =>
      <Show key={family} note={family}><Tag family={family} label={label} /></Show>)}</Row>
      <Row label="Removable: a 24 px target, 44 under a finger">{removed ? <Button size="sm" onClick={() => remove(false)}>Undo</Button>
        : families.map(([family, label]) => <Tag key={family} family={family} label={label} variant="removable" onRemove={() => remove(true)} />)}</Row>
      <Row label="A filter, on and off"><Tag family="teal" label="API" variant="clickable" pressed={pressed} onPressedChange={press} /></Row></>;
  },
  Count: () => <>
    <Row label="Neutral, or a TIM is waiting for you">
      <Show note="Neutral"><Count value={5} /></Show><Show note="Attention"><Count value={2} variant="attention" /></Show>
      <Show note="Past 99"><Count value={104} /></Show><Show note="Zero"><Count value={0} /></Show>
      <Show note="Dot"><Count value={1} variant="dot" attention /></Show></Row>
    <Row label="On an icon"><Surface on="frame"><Line gap={16}>{([[3, false], [2, true]] as const).map(([value, attention]) =>
      <span key={value} style={{ position: 'relative', display: 'inline-flex' }}>
        <IconButton aria-label={`Notifications, ${value} unread`} size="lg" icon={bell} />
        <span style={{ position: 'absolute', inset: 13, pointerEvents: 'none' }}><Count value={value} variant="badge" attention={attention} /></span>
      </span>)}</Line></Surface></Row>
  </>,
  Kbd: () => <>
    <Row label="In an island"><Kbd>Ctrl</Kbd><Kbd>K</Kbd><Note>command palette</Note><Kbd>Esc</Kbd><Note>close</Note></Row>
    <Row label="On a sunken field"><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 999, background: 'var(--kit-surface-sunken)' }}>
      <Note>Search</Note><Kbd sunken>Ctrl K</Kbd></span></Row>
    <Row label="On a phone"><Note>Hidden: there is no keyboard to press.</Note></Row>
  </>,
  Avatar: () => <>
    <Row label="A person: initials, 32 and 24"><Avatar name="Alex" /><Avatar name="Alex Chen" /><Avatar name="Alex" size="dense" /><Avatar name="Alex Chen" size="dense" /></Row>
    <Row label="A picture, or the initials when it does not load"><Avatar variant="image" name="Sam Lake" src={photo} /><Avatar variant="image" name="Sam Lake" size="dense" src={photo} />
      <Avatar variant="image" name="Sam Lake" src="data:image/png;base64,AA==" /></Row>
    <Row label="A TIM keeps its own head, without a disc"><Tim name="indigo" /><Tim name="mousse" size={24} /></Row>
  </>,
  Progress: () => <>
    <Row label="The figure, then the words; the color follows the thresholds"><Columns min={280}>
      <Surface><Progress label="Indigo’s context" variant="thresholds" value={38} detail="76k of 200k tokens" /></Surface>
      <Surface><Progress label="Sable’s context" variant="thresholds" value={82} detail="164k of 200k" /></Surface>
      <Surface><Progress label="Moss’s context" variant="thresholds" value={96} detail="192k of 200k" /></Surface>
      <Surface><Progress label="Export" value={42} detail="21 of 50 files" /></Surface>
      <Surface><Progress label="Indigo is working" variant="beam" value={3} max={5} valueText="3 of 5" detail="The beam only runs while something works" /></Surface>
      <Surface><Progress label="Import" variant="indeterminate" detail="Duration unknown" /></Surface>
    </Columns></Row>
  </>,
  Skeleton: () => <>
    <Row label="The shape of what is coming, after a short delay"><Surface><div style={{ width: 'min(320px,60vw)' }}><Shape /></div></Surface></Row>
    <Row label="Its four shapes"><Columns min={150}>
      <Show fill note="Line"><Skeleton /></Show><Show note="Avatar"><Skeleton variant="avatar" /></Show>
      <Show fill note="Block"><Skeleton variant="block" /></Show><Show note="Pill"><Skeleton variant="pill" /></Show>
    </Columns></Row>
  </>,
  StatePanel({ report }) {
    const [ready, set] = React.useState(false);
    return <><Row label="Empty · loading · error"><Columns min={280}>
      <StatePanel variant="empty" head={<Tim name="mousse" size={72} />} title="No conversations yet"
        description="Write to Moss, it takes care of the rest." actionIcon={plus} actionLabel="New conversation" onAction={() => report('Conversation started')} />
      <Surface on="island" pad={24}><StatePanel variant="loading" label="Loading conversations"><Shape /></StatePanel></Surface>
      {ready ? <Surface on="island" pad={24}><StatusPill surface="island" state="done" /></Surface> : <StatePanel variant="error" title="Couldn’t load conversations"
        cause="The server is not responding (error 503)." description="Your conversations are safe." onRetry={() => set(true)} />}
    </Columns></Row>
      <Row label="Without the glow · compact, inside a list"><Columns min={280}>
        <Surface pad={0}><StatePanel variant="empty" flat head={<Tim name="prune" size={72} />} title="No projects yet"
          description="Group conversations and files that belong together." actionLabel="New project" onAction={() => report('Project created')} /></Surface>
        <Surface><StatePanel variant="empty-compact" title="No matches." action={<Button variant="link" onClick={() => report('Filters cleared')}>Clear the filters</Button>} /></Surface>
      </Columns></Row></>;
  },
  Table({ phone }) {
    const [selected, set] = React.useState<string[]>(['tokens']);
    const [sort, order] = React.useState<React.ComponentProps<typeof Table>['sort']>({ column: 'time', direction: 'descending' });
    const way = sort?.direction === 'ascending' ? 1 : -1;
    const rows = [...tasks].sort((a, b) => way * (sort?.column === 'time' ? a.seconds - b.seconds : a.title.localeCompare(b.title))).map(task => ({
      id: task.id, title: task.title, status: { column: 'state', state: task.state }, subtitle: 'cost' in task ? `${task.name} · ${task.time}` : task.name,
      cells: {
        // The name is enough here: a head would lose its contrast on a selected row.
        tim: task.name, project: task.project, time: 'time' in task ? task.time : null, cost: 'cost' in task ? task.cost : null,
      },
    }));
    const columns = [{ key: 'title', label: 'Task', sortable: true }, { key: 'tim', label: 'TIM' }, { key: 'project', label: 'Project', muted: true },
      { key: 'time', label: 'Duration', numeric: true, sortable: true }, { key: 'cost', label: 'Cost', numeric: true }, { key: 'state', label: 'Status' }];
    return <>
      <Row label={phone ? 'On a phone, a list: tap a row for the rest' : 'Sort a column, select rows'}><div style={{ width: '100%', overflowX: 'auto' }}>
        <Table label="Tasks" variant="selectable" columns={columns} sort={sort} onSort={order} rows={rows} selected={selected} onSelectionChange={set}
          checkbox={props => <Checkbox {...props} label={<span className="sr-only">{props['aria-label']}</span>} />} /></div></Row>
      <Row label="Read only"><div style={{ width: '100%', overflowX: 'auto' }}>
        <Table label="Latest tasks" columns={columns.filter(column => column.key !== 'cost')} rows={rows.slice(0, 3)} /></div></Row>
    </>;
  },
  ListRow({ phone }) {
    const [chosen, choose] = React.useState('Indigo');
    const face = (tim?: TimName, name = 'Alex') => tim ? <Tim name={tim} /> : <Avatar name={name} decorative />;
    return <>
      <Row label="States"><div style={{ width: '100%', maxWidth: 520 }}><Surface pad={4}><div style={{ display: 'grid', gap: 2 }}>
        {conversations.map(({ tim, name, text, time, note, as, look }) => <div key={name} data-row="" style={{ display: 'grid', alignItems: 'center', gap: 12,
          gridTemplateColumns: phone ? 'minmax(0,1fr)' : 'minmax(0,1fr) 100px' }}>
          <Show fill as={as}><ListRow title={name} head={face(tim, name)} subtitle={text} time={time} variant={look ?? 'default'} /></Show>
          {!phone && <Note>{note}</Note>}
        </div>)}
      </div></Surface></div></Row>
      <Row label="A live list, with a status"><div style={{ width: '100%', maxWidth: 420 }}><Surface pad={4}><div style={{ display: 'grid', gap: 2 }}>
        {tasks.slice(0, 4).filter((task, index) => index !== 3).map(({ tim, name, state, title }) => <ListRow key={name} title={name} head={<Tim name={tim} state={state} />} subtitle={title} time="10:24"
          status={<StatusPill state={state} />} variant={chosen === name ? 'selected' : 'default'} onClick={() => choose(name)} />)}
      </div></Surface></div></Row>
      <Row label="In a narrow list: titles on two lines, and a second level"><div style={{ width: '100%', maxWidth: 300 }}><Surface pad={4}>
        <ListRow title="Put the spring catalogue online before Friday" titleLines={2} head={<Tim name="indigo" state="working" />} subtitle="Indigo" time="14:32" />
        <ListRow level={2} title="Layout and pictures of the opening article" titleLines={2} status={<StatusDot state="waiting" />} subtitle="Maple" time="14:08" />
        <ListRow level={2} title="Shipping costs by country" titleLines={2} status={<StatusDot state="done" />} subtitle="Moss" time="10:15" />
      </Surface></div></Row>
    </>;
  },
  SettingsRow() {
    const [on, set] = React.useState(true);
    const [model, setModel] = React.useState('Balanced');
    const [theme, setTheme] = React.useState('Light');
    return <Row label="The whole first line is the switch’s label"><div style={{ width: '100%', maxWidth: 560 }}><Surface pad={4}><div>
      <SettingsRow variant="switch" title="Restart a blocked TIM" description="After 30 s without an answer, Timon restarts it once."
        control={props => <Switch {...props} checked={on} onCheckedChange={set} />} />
      <SettingsRow variant="select" title="Default model" description="For any conversation without a preference."
        control={props => <Select {...props} size="sm" options={options('Fast', 'Balanced', 'Thorough')} value={model} onValueChange={setModel} sheet={sheet} />} />
      <SettingsRow variant="segmented" title="Theme" description="Follows the system if you like."
        control={props => <PillTabs aria-label="Theme" aria-describedby={props['aria-describedby']} size="xs" options={options('Dark', 'Light', 'Auto')} value={theme} onValueChange={setTheme} />} />
      <SettingsRow variant="switch" disabled title="Cloud backup" description="Not available: no account connected."
        control={props => <Switch {...props} checked={false} onCheckedChange={set} />} />
    </div></Surface></div></Row>;
  },
  NotificationFeed({ report }) {
    const [items, set] = React.useState<React.ComponentProps<typeof NotificationFeed>['items']>(() => notices.map(({ tim, ...notice }) => ({ ...notice, head: <Tim name={tim} state={'state' in notice ? notice.state : 'done'} /> })));
    const read = (id: string) => set(items.map(item => item.id === id ? { ...item, unread: false } : item));
    return <>
      <Row label="Blocked with an action · waiting for you · read"><Stack><div style={{ width: '100%', maxWidth: 440 }}><Surface pad={0}>
        <NotificationFeed onOpen={id => { read(id); report(id); }} onMarkRead={read} emptyAction={<Button variant="link" onClick={() => report('Home')}>Go to Home</Button>}
          items={items.map(item => item.id === 'maple' ? { ...item, action: <Button size="sm" onClick={() => report('Conversation opened')}>Open the conversation</Button> } : item)} />
      </Surface></div>
        <Line><Button size="sm" onClick={() => set(items.map(item => ({ ...item, unread: false })))}>Mark all as read</Button>
          <Button size="sm" onClick={() => set([])}>Clear the feed</Button></Line></Stack></Row>
      <Row label="Empty"><Surface><NotificationFeed items={[]} onOpen={() => {}} onMarkRead={() => {}} emptyAction={<Button variant="link" onClick={() => report('Home')}>Go to Home</Button>} /></Surface></Row>
    </>;
  },
};

/** The loading shape of a conversation, as the state panel and the skeleton page show it. */
function Shape() {
  return <div style={{ display: 'grid', gap: 12 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Skeleton variant="avatar" />
      <div style={{ display: 'grid', gap: 8 }}><Skeleton style={{ width: 140 }} /><Skeleton style={{ width: 90 }} /></div></div>
    <Skeleton /><Skeleton style={{ width: '82%' }} /><Skeleton style={{ width: '64%' }} /><Skeleton variant="block" />
    <div style={{ display: 'flex', gap: 8 }}><Skeleton variant="pill" style={{ width: 72 }} /><Skeleton variant="pill" style={{ width: 56 }} /></div>
  </div>;
}

/** Fictional: a landscape in four shapes, so that no real face is shown. */
const photo = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="#8fb7c9" d="M0 0h32v32H0z"/><circle cx="22" cy="10" r="4" fill="#ffe3b8"/><path fill="#4f7a68" d="M0 22 10 12l8 9 5-5 9 9v7H0z"/><path fill="#2f5547" d="M0 27l12-6 20 7v4H0z"/></svg>');
