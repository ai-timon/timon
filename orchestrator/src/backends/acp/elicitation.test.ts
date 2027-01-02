/**
 * `elicitation/create` read into the question card's terms and back: what the card can show, what it
 * cannot (and so is declined), and the `content` the answers make. The wait on the person is the
 * driver's (`driver-elicitation.test.ts`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseElicitation, type AcpElicitationForm } from './elicitation.js';

/** Kimi Code 2.10.1's form for one question of each kind (`questionRequestToElicitationParams`). */
const KIMI_FORM = {
  sessionId: 's-1',
  toolCallId: 'tool-1',
  mode: 'form',
  message: 'Which database should the service use?\nWhich checks should run before each commit?',
  requestedSchema: {
    type: 'object',
    properties: {
      q0: {
        type: 'string',
        title: 'Database',
        oneOf: [{ const: 'Postgres', title: 'Postgres', description: 'A server' }, { const: 'SQLite', title: 'SQLite' }],
      },
      q1: { type: 'array', title: 'Checks', minItems: 1, items: { anyOf: [{ const: 'Lint', title: 'Lint' }, { const: 'Tests', title: 'Tests' }] } },
    },
    required: ['q0', 'q1'],
  },
};

function form(raw: unknown): AcpElicitationForm {
  const got = parseElicitation(raw);
  assert.ok(got.ok, got.ok ? '' : got.reason);
  return got.form;
}

function refused(raw: unknown): string {
  const got = parseElicitation(raw);
  assert.equal(got.ok, false);
  return got.ok ? '' : got.reason;
}

const withProperties = (properties: Record<string, unknown>, required: string[] = Object.keys(properties), message = 'Pick one') => ({
  sessionId: 's-1', mode: 'form', message, requestedSchema: { type: 'object', properties, required },
});

test('Kimi Code\'s form: one question per field, the message line as its text, the title as its header', () => {
  const f = form(KIMI_FORM);
  assert.equal(f.sessionId, 's-1');
  assert.equal(f.toolCallId, 'tool-1');
  assert.deepEqual(f.questions, [
    {
      id: 'q0',
      question: 'Which database should the service use?',
      header: 'Database',
      options: [{ id: 'Postgres', label: 'Postgres', description: 'A server' }, { id: 'SQLite', label: 'SQLite' }],
    },
    {
      id: 'q1',
      question: 'Which checks should run before each commit?',
      header: 'Checks',
      options: [{ id: 'Lint', label: 'Lint' }, { id: 'Tests', label: 'Tests' }],
      multiSelect: true,
    },
  ]);
});

test('the answers come back as the choices\' values: one for a single choice, a list for a multiple one', () => {
  const f = form(KIMI_FORM);
  assert.deepEqual(
    f.content({ q0: { selected: ['SQLite'], text: '' }, q1: { selected: ['Lint', 'Tests'], text: '' } }),
    { q0: 'SQLite', q1: ['Lint', 'Tests'] },
  );
});

test('a required field left without an answer fills no form: the driver declines', () => {
  const f = form(KIMI_FORM);
  assert.equal(f.content({ q0: { selected: ['SQLite'], text: '' }, q1: { selected: [], text: '' } }), null);
  assert.equal(f.content({ q1: { selected: ['Lint'], text: '' } }), null);
  // Words typed beside a choice match none of its values.
  assert.equal(f.content({ q0: { selected: [], text: 'MySQL' }, q1: { selected: ['Lint'], text: '' } }), null);
});

test('a multiple choice outside its bounds fills no form', () => {
  const f = form(withProperties({ pick: { type: 'array', minItems: 1, maxItems: 1, items: { type: 'string', enum: ['a', 'b'] } } }));
  assert.deepEqual(f.content({ pick: { selected: ['a'], text: '' } }), { pick: ['a'] });
  assert.equal(f.content({ pick: { selected: ['a', 'b'], text: '' } }), null);
});

test('a free-text field takes what was typed, within its lengths; an optional one may stay empty', () => {
  const f = form(withProperties({
    name: { type: 'string', title: 'Project name', minLength: 2, maxLength: 10 },
    note: { type: 'string', title: 'Note' },
  }, ['name'], 'Name the project\nAnything to add?'));
  assert.equal(f.questions[0]!.options, undefined, 'free text: no options');
  assert.equal(f.questions[0]!.question, 'Name the project');
  assert.deepEqual(f.content({ name: { selected: [], text: 'atlas' }, note: { selected: [], text: '' } }), { name: 'atlas' });
  assert.equal(f.content({ name: { selected: [], text: 'a' } }), null, 'shorter than minLength');
  assert.equal(f.content({ name: { selected: [], text: 'a-very-long-name' } }), null, 'longer than maxLength');
});

test('a plain `enum` is offered as its values', () => {
  const f = form(withProperties({ size: { type: 'string', enum: ['small', 'large'] } }));
  assert.deepEqual(f.questions[0]!.options, [{ id: 'small', label: 'small' }, { id: 'large', label: 'large' }]);
  assert.equal(f.questions[0]!.question, 'Pick one');
});

test('several fields with a message that is not one line each: each field shows its own title', () => {
  const f = form(withProperties({
    a: { type: 'string', title: 'First', enum: ['x', 'y'] },
    b: { type: 'string', title: 'Second', description: 'More', enum: ['x', 'y'] },
  }, ['a', 'b'], 'Two questions'));
  assert.deepEqual(f.questions.map((q) => q.question), ['Two questions\n\nFirst', 'Second\n\nMore']);
});

test('what the card cannot show is refused, never answered in the person\'s place', () => {
  assert.match(refused(withProperties({ n: { type: 'number' } })), /cannot show/);
  assert.match(refused(withProperties({ b: { type: 'boolean' } })), /cannot show/);
  assert.match(refused(withProperties({ email: { type: 'string', format: 'email' } })), /pattern or format/);
  assert.match(refused(withProperties({ code: { type: 'string', pattern: '^[0-9]+$' } })), /pattern or format/);
  assert.match(refused(withProperties({ tags: { type: 'array', items: { anyOf: [] } } })), /without choices/);
  assert.match(refused(withProperties({})), /no field/);
  const five = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((k) => [k, { type: 'string' }]));
  assert.match(refused(withProperties(five)), /at most 4/);
  assert.match(refused(withProperties({ a: { type: 'string' } }, ['a', 'ghost'])), /required but not described/);
});

test('only a session-scoped form is read: url mode, a request scope or a malformed request are refused', () => {
  refused({ ...KIMI_FORM, mode: 'url', url: 'https://example.com' });
  const { sessionId: _sessionId, ...noSession } = KIMI_FORM;
  refused({ ...noSession, requestId: 7 });
  refused({ ...KIMI_FORM, requestedSchema: { properties: 'nope' } });
  refused(null);
  refused('elicitation');
});
