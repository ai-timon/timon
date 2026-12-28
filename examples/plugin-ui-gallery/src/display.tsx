import React, { useState } from 'react';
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
  KitButton as Button,
  KitCheckbox as Checkbox
} from '@timon/ui';
import { Row, Stack, agents, head, states, type Example } from './shared';

export const display: Record<string, Example> = {
  StatusDot: () => <>{(['small', 'micro'] as const).map(size =>
    <Row key={size} label={size}>{states.map(state => <StatusDot key={state} state={state} size={size} />)}</Row>)}</>,
  StatusPill: () => <><Row label="Task states">{states.map(state => <StatusPill key={state} state={state} />)}</Row>
    <Row label="With details"><StatusPill state="working" detail="2 of 5" /><StatusPill state="blocked" detail="Missing file" /></Row></>,
  Tag() {
    const [pressed, press] = useState(false);
    const [removed, remove] = useState(false);
    return <><Row label="Categories">{(['teal', 'azure', 'violet', 'orchid', 'rose', 'sand'] as const).map((family, i) =>
      <Tag key={family} family={family} label={['Field', 'Water', 'Night', 'Flora', 'Trail', 'Dunes'][i]!} />)}</Row>
      <Row label="Toggle · remove"><Tag family="teal" label="Routes" variant="clickable" pressed={pressed} onPressedChange={press} />
        {removed ? <Button onClick={() => remove(false)}>Undo</Button> : <Tag family="sand" label="Maps" variant="removable" onRemove={() => remove(true)} />}</Row></>;
  },
  Count: () => <Row label="Totals · attention · overflow"><Count value={0} /><Count value={5} />
    <Count value={12} variant="attention" /><Count value={104} variant="badge" /><Count value={1} variant="dot" /></Row>,
  Kbd: () => <Row label="Shortcuts"><Kbd>Ctrl K</Kbd><Kbd>Enter</Kbd><Kbd sunken>Esc</Kbd></Row>,
  Avatar: () => <Row label="Regular · dense · image fallback">
    <Avatar name="Alex Chen" decorative /> Alex Chen <Avatar name="Lee" size="dense" decorative /> Lee
    <Avatar variant="image" name="Sam Lake" decorative /> Sam Lake</Row>,
  Progress: () => <Row label="Progress · thresholds · unknown duration"><Stack>
    <Progress label="Indexing" value={42} /><Progress label="Map layers" value={64} variant="beam" />
    {[35, 75, 96].map(value => <Progress key={value} label="Usage" variant="thresholds" value={value} />)}
    <Progress label="Connecting" variant="indeterminate" />
  </Stack></Row>,
  Skeleton: () => <Row label="After a short delay"><Skeleton variant="avatar" /><Skeleton variant="pill" /><Skeleton /><Skeleton variant="block" /></Row>,
  StatePanel({ report }) {
    const [ready, set] = useState(false);
    return <><Row label="Empty"><Stack>
      <StatePanel variant="empty" head={head} title="No routes yet" description="Your saved routes will appear here."
        actionLabel="Add a route" onAction={() => report('Route added')} />
      <StatePanel variant="empty-compact" title="No matches" /></Stack></Row>
      <Row label="Loading · retry"><Stack><StatePanel variant="loading" label="Loading routes"><Skeleton /></StatePanel>
        {ready ? <StatusPill state="done" /> : <StatePanel variant="error" title="Couldn’t load routes" description="Check your connection and try again."
          cause="Offline" onRetry={() => set(true)} />}</Stack></Row></>;
  },
  Table() {
    const [selected, set] = useState(['Moss']);
    const [sort, order] = useState<React.ComponentProps<typeof Table>['sort']>({ column: 'name', direction: 'ascending' });
    const rows = agents.map(({ name, state }) => ({ id: name, title: name, cells: {}, status: { column: 'state', state } }));
    rows.sort((a, b) => a.title.localeCompare(b.title) * (sort?.direction === 'ascending' ? 1 : -1));
    return <Row label="Sort by name and select rows"><Stack>
      <Table label="Team" variant="selectable" columns={[{ key: 'name', label: 'Name', sortable: true }, { key: 'state', label: 'Status' }]}
        sort={sort} onSort={order} rows={rows} selected={selected} onSelectionChange={set}
        checkbox={props => <Checkbox {...props} label={<span className="sr-only">{props['aria-label']}</span>} />} />
    </Stack></Row>;
  },
  ListRow() {
    const [chosen, set] = useState(1);
    return <Row label="Unread · selected · read"><Stack>{agents.slice(0, 3).map(({ name, state }, i) =>
      <ListRow key={name} title={name} head={<Avatar name={name} />} subtitle="Atlas · Field notes" time="10:24"
        status={<StatusDot state={state} />} variant={chosen === i ? 'selected' : i ? 'default' : 'unread'} onClick={() => set(i)} />)}</Stack></Row>;
  },
  SettingsRow() {
    const [on, set] = useState(true);
    return <Row label="On · locked"><Stack>{[false, true].map(disabled =>
      <SettingsRow key={String(disabled)} variant="switch" disabled={disabled} title={disabled ? 'Team reports' : 'Daily summary'}
        description={disabled ? 'Managed by your team' : 'Show a summary each morning'}
        control={props => <Switch {...props} checked={disabled || on} onCheckedChange={set} />} />)}</Stack></Row>;
  },
  NotificationFeed({ report }) {
    const [items, set] = useState(agents.slice(0, 3).map(({ name }, i) => ({
      id: name, title: name, time: '10:24', detail: 'Route updated', unread: i !== 2, head: <Avatar name={name} />,
    })));
    const read = (id: string) => set(items.map(item => item.id === id ? { ...item, unread: false } : item));
    return <Row label="Unread · read · empty"><Stack>
      <NotificationFeed items={items} onOpen={id => { read(id); report(id); }} onMarkRead={read} />
      <Button onClick={() => set([])}>Clear feed</Button>
    </Stack></Row>;
  },
};
