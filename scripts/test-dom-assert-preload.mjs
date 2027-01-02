/**
 * Test preload set by scripts/run-tests.mjs: a strict equality that fails on a
 * page element reports a short message.
 *
 * Why: React hangs its whole internal tree on the elements it renders. When
 * `assert.equal(document.activeElement, button)` fails, Node describes both
 * operands for the message, that tree included: a page of five rows exhausts
 * 2 GB. The limits of run-tests.mjs do not always stop it, the memory being
 * reserved before it is resident.
 *
 * The verdict stays Node's own. An assertion that passes, and one that fails
 * without a page element, go straight to the original function. Otherwise the
 * original still fails, but on short labels in place of the elements: a
 * message or an Error given by the test is then handled as usual. `actual` and
 * `expected` on the error are those labels too, since reporters describe them.
 *
 * Loose `equal` and `notEqual` (`node:assert` without `/strict`) are left
 * alone: `==` may convert an element to a string.
 *
 * Not covered: a `deepEqual` that fails on a list of elements costs as much.
 * Compare what the elements say instead (their text, their ids).
 */
import { createRequire, syncBuiltinESMExports } from 'node:module';

// The CommonJS object: the one every import style reads from.
const assert = createRequire(import.meta.url)('node:assert');

const isNode = (v) => v !== null && typeof v === 'object' && typeof v.nodeType === 'number';

/** What the message shows for an operand. Another object may lead back to the
 *  same tree (a list of elements, a React ref), so it is not described either. */
function label(v) {
  if (isNode(v)) {
    const name = v.getAttribute?.('id') ?? v.getAttribute?.('aria-label');
    return `<${String(v.nodeName).toLowerCase()}${name ? ` "${name.slice(0, 80)}"` : ''}>`;
  }
  if (typeof v === 'function') return '[a function]';
  return v !== null && typeof v === 'object' ? '[an object]' : v;
}

/** The wrapper's own line says nothing about the test that failed. */
function withoutOwnFrame(error) {
  if (error instanceof assert.AssertionError && typeof error.stack === 'string') {
    error.stack = error.stack.split('\n').filter((l) => !/^\s+at .*test-dom-assert-preload\.mjs/.test(l)).join('\n');
  }
  return error;
}

function shortOnNodes(original, passesWhenSame) {
  return function (...args) {
    const [actual, expected, ...message] = args;
    try {
      if (args.length < 2 || Object.is(actual, expected) === passesWhenSame || !(isNode(actual) || isNode(expected))) {
        return original.apply(this, args);
      }
      const shown = label(actual);
      let other = label(expected);
      // Two rows of a list often read the same: the original must still fail.
      if (passesWhenSame && shown === other) other = `${other} (another one)`;
      return original.call(this, shown, other, ...message);
    } catch (error) {
      throw withoutOwnFrame(error);
    }
  };
}

const { strict } = assert;
assert.strictEqual = strict.strictEqual = strict.equal = shortOnNodes(assert.strictEqual, true);
assert.notStrictEqual = strict.notStrictEqual = strict.notEqual = shortOnNodes(assert.notStrictEqual, false);
// Named imports are copies of these properties: refresh them.
syncBuiltinESMExports();
