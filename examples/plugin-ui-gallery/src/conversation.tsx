import React from 'react';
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
  KitIconButton as IconButton,
  KitPillTabs as Segment,
  KitInput as Input,
  KitSwitch as Switch
} from '@timon/ui';
import { Board, On, PhoneBottom, State } from './board';
import { Tim, type TimName, type TimState } from './mascots';
import { Icon, Row, Stack, sheet, type Example } from './shared';

const from = (tim: TimName, name: string, state?: TimState) => ({ name, head: <Tim name={tim} state={state} size={32} /> });
const indigo = from('indigo', 'Indigo');
const mousse = from('mousse', 'Mousse');
const context = { project: 'Prune Studio', branch: 'feature/redesign-of-the-topbar-components', model: 'Indigo · medium thinking', folder: 'Prune Studio › working copy 2' };
const draft = 'Add the light theme too';
const noop = () => {};

const file = <Icon path="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Zm0 0v5h5" />;
const terminal = <Icon path="m5 8 4 4-4 4M12 17h7" />;
const find = <Icon path="M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 0 0 15 0ZM16 16l5 5" />;

const panel: React.ComponentProps<typeof ContextRing>['renderPanel'] = (content, _anchor, close) => sheet(content, close);
const ring = <ContextRing used={64000} limit={200000} renderPanel={panel} />;

const code = [
  { kind: 'keyword', text: 'export const' }, ' ', { kind: 'function', text: 'BAR_HEIGHT' }, ' = ', { kind: 'number', text: '52' }, ';\n',
  { kind: 'keyword', text: 'export const' }, ' ', { kind: 'function', text: 'ISLAND_RADIUS' }, ' = ', { kind: 'number', text: '20' }, ';\n',
  { kind: 'keyword', text: 'await' }, ' ', { kind: 'function', text: 'run' }, '(', { kind: 'string', text: '"npm test"' }, ');',
] as const;
const output = <>$ npm test -- topbar.test.ts{'\n'}14 tests, 14 passed{'\n'}<b>Done</b> · 1.8 s</>;
const read = { name: 'Read', icon: file, argument: 'app/src/components/topbar.tsx', variant: 'done', duration: '12 ms', output: '214 lines' } as const;
const run = { name: 'Command', icon: terminal, argument: 'npm test -- topbar.test.ts', variant: 'done', duration: '1.8 s', output } as const;
const lint = { name: 'Command', icon: terminal, argument: 'npm run lint', variant: 'failed', duration: '0.4 s', output: '2 warnings, 1 error' } as const;
const quote = 'I suggest one bar height of 52 px, and 20 px corners for the islands.';

const turns = [{ id: 'a', text: 'Open the pull request once it is green' }, { id: 'b', text: 'Then sum up what changed in the tokens' }];

const recipients = [
  { id: 'cannelle', name: 'Cannelle', state: 'blocked', head: <Tim name="cannelle" state="blocked" /> },
  { id: 'indigo', name: 'Indigo', state: 'idle', head: <Tim name="indigo" /> },
  { id: 'mousse', name: 'Mousse', state: 'working', head: <Tim name="mousse" state="working" /> },
] as const;
const message = 'Check the light theme before you merge.';
const page = 'Board · “Review the charter v2”';

/** A card that waits is not part of the conversation yet: it sits on the composer and stays there. */
function Waiting({ card }: { card: React.ReactNode }) {
  const [text, edit] = React.useState('');
  return <Row label="While it waits: on the composer, stuck there, and the conversation scrolls behind it">
    <div style={{ width: '100%', maxWidth: 620, height: 460, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <MessageBubble variant="person" name="Alex" time="16:40">Put the measures of the shell in one place.</MessageBubble>
      <MessageBubble variant="tim" {...indigo} time="16:41">{quote}</MessageBubble>
      <MessageBubble variant="person" name="Alex" time="16:41">Approved, go on.</MessageBubble>
      <MessageBubble variant="tim" {...indigo} time="16:42">The measures are in one place and the tests pass.</MessageBubble>
      <Composer name="Indigo" value={text} onChange={edit} onSend={noop} onQueue={noop} onStop={noop} onDictate={noop} waiting={card} />
    </div></Row>;
}

export const conversation: Record<string, Example> = {
  MessageBubble: () => <>
    <Row label="A conversation, as one reads it"><div style={{ width: '100%', maxWidth: 820, display: 'grid', gap: 20 }}>
      <MessageBubble variant="person" name="Alex" time="16:41">
        <ReplyQuote author="Indigo" time="16:38">{quote}</ReplyQuote>
        <p>Approved, and run the tests before you push the branch.</p>
      </MessageBubble>
      <MessageBubble variant="tim-thinking" {...indigo} time="16:42" elapsed="12 s">
        <ToolCard variant="stack" tools={[{ id: '1', ...read }, { id: '2', ...run }, { id: '3', ...lint }]} />
        <p>Done: the measures of the shell are in one place and the tests pass <em>before</em> the push. The linter raises two warnings, nothing serious.</p>
        <CodeBlock language="TypeScript" variant="with-line-numbers" code={code} />
      </MessageBubble>
    </div></Row>
    <Row label="States"><Board>
      <State name="Person" note="a bubble, on the right"><MessageBubble variant="person" name="Alex" time="16:41">Approved.</MessageBubble></State>
      <State name="TIM" note="no bubble: its answer takes the page"><MessageBubble variant="tim" {...mousse} time="16:44">The plan is ready.</MessageBubble></State>
      <State name="Thinking"><MessageBubble variant="tim-thinking" {...from('sable', 'Sable', 'working')} time="16:45" elapsed="4 s" /></State>
    </Board></Row>
  </>,
  ReplyQuote: () => <Row label="No coloured bar on the side"><Board>
    <State name="Short"><ReplyQuote author="Indigo" time="16:38">Two corrections, then I merge.</ReplyQuote></State>
    <State name="Long" note="held to one line, two on a phone"><ReplyQuote author="Indigo" time="16:38">{quote.repeat(3)}</ReplyQuote></State>
    <State name="In a message" note="a click goes back to the original"><MessageBubble variant="person" name="Alex" time="16:41">
      <ReplyQuote author="Indigo" time="16:38" messageId="gallery-original">{quote}</ReplyQuote><p>Approved.</p></MessageBubble></State>
    <State name="Original" note="receives the focus"><MessageBubble id="gallery-original" variant="tim" {...indigo} time="16:38">{quote}</MessageBubble></State>
  </Board></Row>,
  ToolCard: () => <Row label="Folded by default, the state at the end of the line"><Board min={360}>
    <State name="Done"><ToolCard {...read} /></State>
    <State name="Failed" note="red, and the word for a screen reader"><ToolCard {...lint} /></State>
    <State name="Running" note="no percentage"><ToolCard name="Search" icon={find} argument="--kit-radius" variant="running" output="3 files so far" /></State>
    <State name="Running" note="38%"><ToolCard name="Command" icon={terminal} argument="npm run build" variant="running" progress={38} output="Compiling…" /></State>
    <State name="Up to three" note="one under the other"><ToolCard variant="stack" tools={[{ id: '1', ...read }, { id: '2', ...run }, { id: '3', ...lint }]} /></State>
    <State name="From four" note="one line, to unfold"><ToolCard variant="stack" tools={[
      { id: '1', ...read }, { id: '2', ...run }, { id: '3', ...lint }, { id: '4', name: 'Search', icon: find, argument: 'topbar', variant: 'done', duration: '30 ms', output: '4 results' }]} /></State>
  </Board></Row>,
  CodeBlock: () => <Row label="Sunken, no line under its header"><Board min={400}>
    <State name="Numbered"><CodeBlock language="TypeScript" variant="with-line-numbers" code={code} /></State>
    <State name="Plain"><CodeBlock language="TypeScript" code={code} /></State>
    <State name="One command" note="the button shows on hover, always there under a finger"><CodeBlock variant="short" code="git push origin redesign/charter-v2" /></State>
    <State name="Copy refused" note="the reason is written"><CodeBlock language="Shell" code="npm test" onCopy={() => Promise.reject(new Error())} /></State>
  </Board></Row>,
  QueuedTurnsPanel() {
    const [queue, set] = React.useState(turns);
    const [text, edit] = React.useState('');
    return <Row label="What leaves after this turn"><Board min={360}>
      <State name="Queue" note="edit puts the text back in the field; empty, the panel goes away">
        <QueuedTurnsPanel turns={queue} onEdit={turn => { edit(turn.text); set(queue.filter(t => t !== turn)); }}
          onRemove={turn => set(queue.filter(t => t !== turn))} />
        <Input label="Your message" value={text} onChange={event => edit(event.target.value)} />
      </State>
    </Board></Row>;
  },
  Composer({ phone, report }) {
    const [text, edit] = React.useState('');
    const [working, set] = React.useState(false);
    const [queue, enqueue] = React.useState(turns);
    const [files, attach] = React.useState([{ id: 'topbar', name: 'topbar.tsx' }]);
    const [dictating, dictate] = React.useState(false);
    const [asked, answer] = React.useState('');
    const [hand, holds] = React.useState<'left' | 'right'>('right');
    const still = { name: 'Indigo', onChange: noop, onSend: noop, onQueue: noop, onStop: noop, onAttach: noop, onDictate: noop, model: context.model };
    const tims = <IconButton size="lg" variant="secondary" aria-label="Your TIMs" icon={<Tim name="mousse" size={28} />} onClick={() => report('Your TIMs')} />;
    const onPhone = { ...still, variant: 'phone', corner: tims, hand } as const;
    return <>
      <Row label="Send, queue, stop, and what waits for you stacked on top"><div style={{ width: '100%', maxWidth: 620 }}><Composer name="Indigo" project={context.project} branch="redesign/charter-v2" model={context.model}
        variant={phone ? 'phone' : 'desktop'} hand={hand} corner={tims}
        value={text} onChange={edit} working={working} dictating={dictating}
        onSend={value => { report(value); set(true); edit(''); }} onStop={() => set(false)}
        onQueue={value => { enqueue([...queue, { id: String(Date.now()), text: value }]); edit(''); }}
        waiting={!asked && <PermissionCard {...indigo} command="git push origin redesign/charter-v2" effect="Sends the branch to the remote repository." seconds={45} onDecide={yes => answer(yes ? 'Allowed' : 'Refused')} />}
        queue={<QueuedTurnsPanel turns={queue} onEdit={turn => { edit(turn.text); enqueue(queue.filter(t => t !== turn)); }} onRemove={turn => enqueue(queue.filter(t => t !== turn))} />}
        attachments={files} onRemoveAttachment={id => attach(files.filter(f => f.id !== id))}
        mascot={<Tim name="indigo" size={40} state={working ? 'working' : 'idle'} />}
        onAttach={() => attach([{ id: 'topbar', name: 'topbar.tsx' }])} onDictate={() => dictate(!dictating)} onModel={() => report(context.model)} onContext={() => report(context.branch)}
        phoneContext={<ComposerContext {...context} onCopy={report} renderSheet={sheet} onChangeContext={() => report(context.project)} />} ring={ring} /></div></Row>
      <Row label="States"><Board min={300}>
        <State name="Empty" note="the round button starts a dictation"><Composer {...still} value="" project={context.project} branch="redesign/charter-v2" /></State>
        <State name="Typing" note="Enter sends, Shift Enter starts a new line"><Composer {...still} value={draft} /></State>
        <State name="The TIM is working" note="Stop takes the place of Send"><Composer {...still} value="" working /></State>
        <State name="Working, a message written" note="it joins the queue, Stop stays beside"><Composer {...still} value={draft} working /></State>
        <State name="Dictating"><Composer {...still} value="" dictating /></State>
        <State name="Error" note="the text stays, nothing is lost"><Composer {...still} value={draft} error="Message not sent: connection lost." /></State>
        <State name="Unavailable" note="the reason is written"><Composer {...still} value="" disabledReason="Indigo is paused." /></State>
      </Board></Row>
      <Row label="On a phone: the button of your TIMs sits under the thumb">
        <Segment aria-label="Hand holding the phone" options={[{ value: 'left', label: 'Left hand' }, { value: 'right', label: 'Right hand' }]}
          value={hand} onValueChange={value => holds(value === 'left' ? 'left' : 'right')} />
        <Board min={320}>
          <State name="At rest" note="one line until the field takes the focus"><PhoneBottom><Composer {...onPhone} value="" /></PhoneBottom></State>
          <State name="Writing" note="send at the top right of the field"><PhoneBottom><Composer {...onPhone} value={draft} /></PhoneBottom></State>
          <State name="Working" note="stop at the same place"><PhoneBottom><Composer {...onPhone} value="" working /></PhoneBottom></State>
        </Board></Row>
    </>;
  },
  ComposerContext: ({ report }) => <Row label="On a phone: one chip at a time, the next one peeks"><Board min={320}>
    <State name="Swipe, or the arrows" note="project, branch, model; a tap opens the details"><On fill="surface-3" pad="8px 8px 12px 12px" style={{ maxWidth: 374, boxShadow: 'var(--kit-shadow-2)' }}>
      <ComposerContext {...context} showHint renderSheet={sheet} onCopy={report} onChangeContext={() => report(context.project)} /></On></State>  </Board></Row>,
  ContextRing() {
    const all = [
      ['Unknown window', 'the rail alone, nothing in the middle', 10000, null], ['32%', 'neutral arc', 64000, 200000], ['40%', 'red from 40', 80000, 200000],
      ['86%', 'the panel suggests compacting', 860000, 1000000], ['72%', 'a window of 1.5M', 1080000, 1500000], ['Compacting', 'a quarter of an arc turns', 82000, 128000],
    ] as const;
    const draw = (name: string, used: number, limit: number | null) => <ContextRing used={used} limit={limit} compacting={name === 'Compacting'} model="Indigo · medium thinking"
      generated={name === '86%' ? 4200 : undefined} renderPanel={panel} />;
    return <Row label="The size of the window is in the middle, what the last turn used around it"><Board min={150}>
      {all.map(([name, note, used, limit]) => <State key={name} name={name} note={note}>
        <On fill="surface-3" pad={8} style={{ display: 'flex', alignItems: 'center', gap: 8, width: 'fit-content' }}>
          <span aria-hidden="true" inert style={{ zoom: 3, display: 'inline-flex' }}>{draw(name, used, limit)}</span>{draw(name, used, limit)}</On>
      </State>)}
    </Board></Row>;
  },
  AskBox({ phone, report }) {
    const [recipient, choose] = React.useState<(typeof recipients)[number]>(recipients[1]);
    const [open, show] = React.useState(false);
    const [sent, send] = React.useState(false);
    const [text, edit] = React.useState(message);
    const still = { open: true, inline: true, onOpenChange: noop, recipient, recipients, onRecipient: (r: { id: string }) => choose(recipients.find(x => x.id === r.id)!),
      value: message, onChange: noop, page, onSubmit: noop, onOpenConversation: noop } as const;
    return <>
      <Row label="Without leaving the page"><Button onClick={() => { send(false); show(true); }}>Ask Indigo</Button>
        <AskBox {...still} inline={false} open={open} onOpenChange={value => { show(value); if (value) send(false); }} shortcut={() => false} variant={phone ? 'phone' : 'desktop'} value={text} onChange={edit}
          sent={sent} onSubmit={intent => { report(intent + ' · ' + recipient.name); if (intent === 'ask') send(true); else show(false); }}
          onOpenConversation={() => { show(false); send(false); }} /></Row>
      <Row label="States"><Board min={340}>
        <State name="Written" note="Enter asks, Ctrl Enter informs"><AskBox {...still} /></State>
        <State name="Empty" note="both ways of sending wait for a text"><AskBox {...still} value="" /></State>
        <State name="Sending" note="the button keeps its width; the page is left out, one click puts it back"><AskBox {...still} pageJoined={false} sending="ask" /></State>
        <State name="Error" note="the text is kept; Retry sends the same way"><AskBox {...still} error="Not sent: Timon is not answering. Your text is kept." /></State>
        <State name="Five TIMs or fewer" note="their heads in a line"><AskBox {...still} picker="heads" /></State>
        <State name="Asked"><div style={{ display: 'flex', justifyContent: 'flex-end' }}><AskBox {...still} sent /></div></State>
        <State name="Answered" note="never reopens by itself"><div style={{ display: 'flex', justifyContent: 'flex-end' }}><AskBox {...still} sent answer="“Seen, I do it before the merge.”" /></div></State>
        <State name="Choosing" note="the field stays at the bottom, next to the button"><div style={{ paddingTop: 184 }}><AskBox {...still} pickerOpen /></div></State>
      </Board></Row>
      <Row label="On a phone: the one sheet, on the keyboard"><Board min={320}>
        <State name="Ask"><PhoneBottom height={280}><AskBox {...still} variant="phone" /></PhoneBottom></State>
        <State name="Choosing" note="the best match is nearest the thumb"><PhoneBottom height={280}><AskBox {...still} variant="phone" pickerOpen /></PhoneBottom></State>
      </Board></Row>
    </>;
  },
  DecisionCard() {
    const [answer, set] = React.useState('');
    const [several, setSeveral] = React.useState('');
    return <><Row label="A TIM needs you"><Board>
      <State name="Question">{answer ? <DecisionCard {...mousse} variant="answered" answer={answer} time="16:44" /> :
        <DecisionCard {...mousse} time="2 min ago" question="The plan touches 14 files of the shell. Do I apply it as it is?" primary="Apply the plan" secondary="Ask for a change" onAnswer={set} />}</State>
      <State name="Choices" note="one, several, or your own words">{several ? <DecisionCard {...from('sable', 'Sable')} variant="answered" answer={several} time="16:44" /> :
        <DecisionCard {...from('sable', 'Sable', 'waiting')} time="just now" onAnswers={answers => setSeveral(answers.length + ' answers')} questions={[
          { title: 'Where do the tokens go?', options: [{ label: 'One file', description: 'kit.css' }, { label: 'One per theme', description: 'light.css, dark.css' }] },
          { title: 'Who checks the contrast?', multiSelect: true, options: [{ label: 'Run the script', actor: 'agent' }, { label: 'Look at it', actor: 'user' }] },
        ]} />}</State>
      <Stack>
        <State name="Answered" note="the card folds into one line"><DecisionCard {...mousse} variant="answered" answer="Apply the plan" time="16:44" /></State>
        <State name="Refused"><DecisionCard {...mousse} variant="denied" time="16:44" /></State>
        <State name="Expired"><DecisionCard {...mousse} variant="expired" time="16:46" /></State>
      </Stack>
      <State name="Sending"><DecisionCard {...mousse} busy question="Do I open the pull request?" primary="Open it" secondary="Not yet" onAnswer={noop} /></State>
      <State name="Error"><DecisionCard {...mousse} error="Your answer did not leave. Try again." question="Do I open the pull request?" primary="Open it" secondary="Not yet" onAnswer={noop} /></State>
    </Board></Row>
    <Waiting card={<DecisionCard {...mousse} question="Do I open the pull request?" primary="Open it" secondary="Not yet" onAnswer={noop} />} /></>;
  },
  PermissionCard() {
    const [answer, set] = React.useState('');
    const pending = { ...indigo, command: 'git push origin redesign/charter-v2', effect: 'Sends the branch to the remote repository. It becomes public.', seconds: 45 };
    return <><Row label="Before a command that leaves the machine"><Board>
      <State name="Waiting" note="the delay is written, never a bar that melts">{answer ? <PermissionCard {...indigo} variant="answered" answer={answer} time="16:45" /> :
        <PermissionCard {...pending} onDecide={yes => set(yes ? 'Allowed' : 'Refused')} />}</State>
      <State name="Sending"><PermissionCard {...pending} busy onDecide={noop} /></State>
      <Stack>
        <State name="Answered"><PermissionCard {...indigo} variant="answered" answer="Allowed" time="16:45" /></State>
        <State name="Expired"><PermissionCard {...indigo} variant="expired" at="16:46" /></State>
      </Stack>
    </Board></Row>
    <Waiting card={<PermissionCard {...pending} onDecide={noop} />} /></>;
  },
  PlanCard() {
    const [done, set] = React.useState(false);
    const [review, change] = React.useState(true);
    const step = (title: string, name: string, tim: TimName) => ({ title, name, head: <Tim name={tim} size={20} /> });
    const plan = { title: 'Three tasks for the Quotas page', groups: [{ title: 'Quotas page', steps: [
      step('Mock up the tab', 'Mousse', 'mousse'), step('Wire the queue', 'Indigo', 'indigo'), step('Review and merge', 'Cannelle', 'cannelle'),
    ] }] };
    return <><Row label="Who does what, before anything starts"><Board min={320}>
      <State name="Waiting" note="the TIM of each step is named">{done ? <PlanCard variant="answered" answer="3 tasks launched" time="16:44" /> :
        <PlanCard {...plan} settings={<Switch label="Review before merging" checked={review} onCheckedChange={change} />} onLaunch={() => set(true)} />}</State>
      <State name="Launched"><PlanCard variant="answered" answer="3 tasks launched" time="16:44" /></State>
      <State name="Launching"><PlanCard {...plan} busy onEdit={noop} onLaunch={noop} /></State>
    </Board></Row>
    <Waiting card={<PlanCard {...plan} onLaunch={noop} />} /></>;
  },
  ElicitationCard() {
    const [selected, choose] = React.useState('css');
    const [answer, set] = React.useState('');
    const formats = [{ value: 'css', label: 'CSS file', description: 'timon-tokens.css' }, { value: 'design', label: 'Design tool', description: 'variables and styles' },
      { value: 'dtcg', label: 'DTCG format', description: 'tokens.json' }];
    const ask = { title: 'Where do I export the tokens?', detail: 'Sable · one choice required' };
    return <><Row label="What a TIM asks for, field by field"><Board>
      <State name="Choice" note="the chosen one is filled, on a lighter row">{answer ? <ElicitationCard variant="answered" answer={answer} time="16:44" /> :
        <ElicitationCard {...ask} time="0:45" variant="options" options={formats} selected={selected} onSelect={choose} onSubmit={() => set(formats.find(f => f.value === selected)?.label ?? selected)} />}</State>
      <State name="Nothing chosen" note="the button waits"><ElicitationCard {...ask} variant="options" options={formats.slice(0, 2)} onSelect={noop} onSubmit={noop} /></State>
      <State name="Form"><ElicitationCard title="Name the export" detail="Sable · one field" variant="form" onSubmit={noop}>
        <Input name="file" label="File name" required defaultValue="timon-tokens.css" /></ElicitationCard></State>
      <State name="Answered"><ElicitationCard variant="answered" answer="CSS file" time="16:44" /></State>
    </Board></Row>
    <Waiting card={<ElicitationCard {...ask} variant="options" options={formats} selected={selected} onSelect={choose} onSubmit={noop} />} /></>;
  },
};
