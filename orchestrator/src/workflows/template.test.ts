import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateExpr } from './expr.js';
import { contextValue, interpolateTemplate } from './template.js';

// Ids as the builder's `newNodeId` writes them.
const context = {
  input: { text: 'hi' },
  nodes: {
    'agent-1': { status: 'ok', output: { text: 'drafted', tags: ['a', 'b'] }, taken_port: 'done' },
    'not-1': { status: 'ok', output: { ready: true } },
    'true-x': { status: 'failed', output: null },
    'or-2': { status: 'ok', output: { n: 3 } },
  },
};

test('a template reads a node whose id carries a dash', () => {
  assert.equal(interpolateTemplate('{{nodes.agent-1.output.text}}', context), 'drafted');
  assert.equal(interpolateTemplate('[{{ nodes.agent-1.output.tags }}]', context), '[["a","b"]]');
  assert.equal(interpolateTemplate('{{nodes.agent-1.taken_port}} / {{input.text}}', context), 'done / hi');
  assert.equal(contextValue(context, 'nodes.agent-1.output.text'), 'drafted');
});

test('a template still leaves what is not a path untouched and blanks an unknown one', () => {
  assert.equal(interpolateTemplate('{{nodes.agent-9.output.text}}', context), '');
  assert.equal(interpolateTemplate('{{-1}} {{ 1abc }}', context), '{{-1}} {{ 1abc }}');
});

test('a path never reaches what an object inherits', () => {
  for (const key of ['toString', 'constructor', 'hasOwnProperty', '__proto__', 'constructor.name']) {
    const path = `nodes.agent-1.${key}`;
    assert.equal(interpolateTemplate(`{{${path}}}`, context), '', path);
    assert.equal(contextValue(context, path), undefined, path);
    assert.equal(evaluateExpr(`exists ${path}`, context), false, path);
  }
  // A key the data really carries stays readable, whatever its name.
  const own = JSON.parse('{"out":{"constructor":"Acme","toString":"text"}}') as unknown;
  assert.equal(interpolateTemplate('{{out.constructor}} {{out.toString}}', own), 'Acme text');
  // An object without a prototype is still data.
  const bare: unknown = Object.assign(Object.create(null), { name: 'x' });
  assert.equal(contextValue({ bare }, 'bare.name'), 'x');
});

test('a path reads an array element by its index, and nothing else of the array', () => {
  const lists = {
    nodes: { 'agent-1': { tags: ['alpha', 'beta'], items: [{ name: 'first' }, { name: 'second' }], grid: [[1, 2], [3, 4]] } },
  };
  assert.equal(interpolateTemplate('{{nodes.agent-1.tags.0}}', lists), 'alpha');
  assert.equal(interpolateTemplate('{{nodes.agent-1.items.1.name}}', lists), 'second');
  assert.equal(contextValue(lists, 'nodes.agent-1.grid.1.0'), 3);
  assert.equal(evaluateExpr("nodes.agent-1.tags.0 == 'alpha'", lists), true);
  assert.equal(evaluateExpr('exists nodes.agent-1.tags.2', lists), false);
  for (const key of ['length', 'map', 'constructor', '__proto__', '99', '2', '-1', '00', '01', '1e0', '0x0', '']) {
    const path = `nodes.agent-1.tags.${key}`;
    assert.equal(interpolateTemplate(`{{${path}}}`, lists), '', path);
    assert.equal(contextValue(lists, path), undefined, path);
  }
});

test('a condition reads a node whose id carries a dash', () => {
  assert.equal(evaluateExpr("nodes.agent-1.status == 'ok'", context), true);
  assert.equal(evaluateExpr("nodes.agent-1.output.text contains 'draft'", context), true);
  assert.equal(evaluateExpr('exists nodes.agent-1.output', context), true);
  assert.equal(evaluateExpr('not exists nodes.agent-2.output', context), true);
  assert.equal(evaluateExpr("nodes.agent-1.taken_port=='done'", context), true);
});

test('an identifier that starts with a keyword stays an identifier', () => {
  assert.equal(evaluateExpr('nodes.not-1.output.ready', context), true);
  assert.equal(evaluateExpr("nodes.true-x.status == 'failed'", context), true);
  assert.equal(evaluateExpr('nodes.or-2.output.n > 2 and not nodes.true-x.output', context), true);
  assert.equal(evaluateExpr('notes', { notes: 'x' }), true);
  assert.equal(evaluateExpr('orders or nulls', { orders: false, nulls: 1 }), true);
});

test('the grammar is unchanged: keywords, negative numbers, no arithmetic', () => {
  assert.equal(evaluateExpr('not true or false', {}), false);
  assert.equal(evaluateExpr('x > -1', { x: 0 }), true);
  assert.equal(evaluateExpr('x>-1', { x: 0 }), true);
  assert.equal(evaluateExpr('x == null', { x: null }), true);
  assert.throws(() => evaluateExpr('x - 1', { x: 2 }));
  assert.throws(() => evaluateExpr('x + 1', { x: 2 }));
  // `x-1` is now one identifier, absent from the context: falsy, never a subtraction.
  assert.equal(evaluateExpr('x-1', { x: 2 }), false);
});
