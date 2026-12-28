import React, { useState } from 'react';
import {
  KitMessageBubble as MessageBubble,
  KitReplyQuote as ReplyQuote,
  KitToolCard as ToolCard,
  KitCodeBlock as CodeBlock,
  KitQueuedTurnsPanel as QueuedTurnsPanel,
  KitComposer as Composer,
  KitComposerContext as ComposerContext,
  KitContextRing as ContextRing,
  KitAskBox as AskBox,
  KitDecisionCard as DecisionCard,
  KitPermissionCard as PermissionCard,
  KitPlanCard as PlanCard,
  KitElicitationCard as ElicitationCard,
  KitButton as Button,
  KitInput as Input,
  KitSwitch as Switch
} from '@timon/ui';
import { Row, Stack, agents, head, options, sable, sheet, type Example } from './shared';

const sender = { name: sable.name, head, time: '10:24' };
const context = { project: 'Atlas', branch: 'lake-map', model: 'Pebble', folder: 'Atlas/Routes' };
const text = 'Mark the quietest trail to Pine Lake.';
const turns = [{ id: 'a', text }, { id: 'b', text: 'Add a distance scale.' }];
const panel: React.ComponentProps<typeof ContextRing>['renderPanel'] = (content, _anchor, close) => sheet(content, close);

export const conversation: Record<string, Example> = {
  MessageBubble: () => <Row label="Person · reply · thinking"><Stack>
    <MessageBubble variant="person" name="Alex" time="10:23">{text}</MessageBubble>
    <MessageBubble variant="tim" {...sender}>The cedar trail is quiet in the morning.</MessageBubble>
    <MessageBubble variant="tim-thinking" {...sender} streaming>Checking the elevation…</MessageBubble>
  </Stack></Row>,
  ReplyQuote: () => <Row label="Short · long"><Stack><ReplyQuote author="Alex">{text}</ReplyQuote>
    <ReplyQuote author="Sable">{('The path turns east after the footbridge. ').repeat(14)}</ReplyQuote></Stack></Row>,
  ToolCard: () => <Row label="Expand a call or a stack"><Stack>
    <ToolCard name="Read" argument="Routes.md" variant="running" progress={38} output="Cedar trail" />
    <ToolCard variant="stack" tools={[
      { id: '1', name: 'Search', variant: 'done', duration: '2 s', output: '3 routes' },
      { id: '2', name: 'Read', variant: 'failed', output: 'File unavailable' },
    ]} /></Stack></Row>,
  CodeBlock: () => <Row label="Inline command · numbered source"><Stack>
    <CodeBlock variant="short" code="git status" />
    <CodeBlock language="TypeScript" variant="with-line-numbers" code={'const lake = "Pine";\nconst route = { lake, distance: 23 };'} />
  </Stack></Row>,
  QueuedTurnsPanel() {
    const [queue, set] = useState(turns);
    const [draft, edit] = useState('');
    return <Row label="Edit · remove · empty"><Stack>
      <QueuedTurnsPanel turns={queue} onEdit={turn => { edit(turn.text); set(queue.filter(t => t !== turn)); }}
        onRemove={turn => set(queue.filter(t => t !== turn))} />
      <Input label="Draft" value={draft} onChange={event => edit(event.target.value)} />
    </Stack></Row>;
  },
  Composer({ report }) {
    const [draft, edit] = useState(text);
    const [working, set] = useState(false);
    const [queue, enqueue] = useState<typeof turns>([]);
    const [dictating, dictate] = useState(false);
    return <Row label="Send · queue · stop"><Stack><Composer {...context} name="Sable" value={draft} onChange={edit} working={working}
      onSend={value => { report(value); set(true); edit(''); }} onStop={() => set(false)}
      onQueue={value => { enqueue([...queue, { id: String(queue.length), text: value }]); edit(''); }}
      queue={<QueuedTurnsPanel turns={queue} onEdit={turn => { edit(turn.text); enqueue(queue.filter(t => t !== turn)); }}
        onRemove={turn => enqueue(queue.filter(t => t !== turn))} />}
      mascot={head} onAttach={() => report('Route.md')} onDictate={() => dictate(!dictating)} dictating={dictating}
      onModel={() => report(context.model)} onContext={() => report(context.branch)}
      phoneContext={<ComposerContext {...context} onCopy={report} renderSheet={sheet} onChangeContext={() => report(context.project)} />}
      ring={<ContextRing used={12000} limit={64000} renderPanel={panel} />} /></Stack></Row>;
  },
  ComposerContext: ({ report }) => <Row label="Swipe or open details">
    <ComposerContext {...context} showHint renderSheet={sheet} onCopy={report} onChangeContext={() => report('Atlas')} /></Row>,
  ContextRing: () => <Row label="Normal · high · compacting · unknown">{[15, 44, 84, null].map(value =>
    <ContextRing key={String(value)} used={(value ?? 10) * 1000} limit={value ? 100000 : null}
      compacting={value === 84} model="Pebble" renderPanel={panel} />)}</Row>,
  AskBox({ phone, report }) {
    const recipients = agents.map(({ name }) => ({ id: name, name }));
    const [recipient, choose] = useState(recipients[0]!);
    const [open, show] = useState(false);
    const [draft, edit] = useState(text);
    return <Row label="Choose a recipient · ask or inform"><Button onClick={() => show(true)}>Write to a TIM</Button>
      <AskBox open={open} onOpenChange={show} shortcut={() => false} variant={phone ? 'phone' : 'desktop'}
        recipients={recipients} recipient={recipient} onRecipient={choose} value={draft} onChange={edit} page="Atlas"
        onSubmit={intent => { report(intent + ' · ' + recipient.name); show(false); }}
        onOpenConversation={() => show(false)} /></Row>;
  },
  DecisionCard() {
    const [answer, set] = useState('');
    return <Row label="Question · answered · expired"><Stack>
      {answer ? <DecisionCard {...sender} variant="answered" answer={answer} /> :
        <DecisionCard {...sender} question="Add a contour layer?" primary="Add layer" secondary="Skip" onAnswer={set} />}
      <DecisionCard {...sender} variant="expired" />
    </Stack></Row>;
  },
  PermissionCard() {
    const [answer, set] = useState('');
    return <Row label="Pending · answered · expired"><Stack>
      {answer ? <PermissionCard {...sender} variant="answered" answer={answer} /> :
        <PermissionCard {...sender} command="git status" seconds={42} effect="Preview only. No command runs."
          onDecide={yes => set(yes ? 'Allowed' : 'Denied')} />}
      <PermissionCard {...sender} variant="expired" at="10:25" />
    </Stack></Row>;
  },
  PlanCard() {
    const [done, set] = useState(false);
    const [review, change] = useState(true);
    return <Row label="Edit the plan · launch"><Stack>{done ? <PlanCard {...sender} variant="answered" answer="Started" /> :
      <PlanCard {...sender} title="Publish the trail map" groups={[{ title: 'Map', steps: [
        { title: 'Check the route', name: 'Sable' }, { title: 'Label the lake', name: 'Indigo' },
      ] }]} settings={<Switch label="Review first" checked={review} onCheckedChange={change} />} onLaunch={() => set(true)} />}</Stack></Row>;
  },
  ElicitationCard() {
    const [selected, choose] = useState('');
    const [answer, set] = useState('');
    return <Row label="Options · form · answer"><Stack>
      {answer ? <ElicitationCard {...sender} variant="answered" answer={answer} /> : <>
        <ElicitationCard {...sender} title="Map format" variant="options" options={options('SVG', 'PNG')} selected={selected}
          onSelect={choose} onSubmit={() => set(selected)} />
        <ElicitationCard {...sender} title="Save a copy" variant="form" onSubmit={data => set(String(data.get('file')))}>
          <Input name="file" label="File name" required defaultValue="Trail.svg" />
        </ElicitationCard></>}
    </Stack></Row>;
  },
};
