/** A hidden tab gives its stream back, and takes it again once on screen. */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { holdWhileVisible, HIDDEN_STREAM_GRACE_MS, type ReleaseOutcome } from './hidden-stream';

class Doc extends EventTarget {
  hidden = false;
  show(visible: boolean) {
    this.hidden = !visible;
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => mock.timers.reset());

function setup(doc = new Doc()) {
  const log: string[] = [];
  let outcome: ReleaseOutcome = 'released';
  const hold = holdWhileVisible({
    release: () => { log.push('release'); return outcome; },
    resume: () => { log.push('resume'); },
  }, doc);
  return { doc, hold, log, answer: (next: ReleaseOutcome) => { outcome = next; } };
}

test('a tab left hidden releases its stream after the grace delay, and resumes on screen', () => {
  const { doc, hold, log } = setup();
  doc.show(false);
  mock.timers.tick(HIDDEN_STREAM_GRACE_MS - 1);
  assert.deepEqual(log, []);
  assert.equal(hold.released(), false);
  mock.timers.tick(1);
  assert.deepEqual(log, ['release']);
  assert.equal(hold.released(), true);
  doc.show(true);
  assert.deepEqual(log, ['release', 'resume']);
  hold.opened();
  assert.equal(hold.released(), false);
});

test('a glance at another tab releases nothing', () => {
  const { doc, log } = setup();
  doc.show(false);
  mock.timers.tick(HIDDEN_STREAM_GRACE_MS - 1);
  doc.show(true);
  mock.timers.tick(HIDDEN_STREAM_GRACE_MS * 2);
  assert.deepEqual(log, []);
});

test('a stream still needed is asked for again later', () => {
  const { doc, hold, log, answer } = setup();
  answer('busy');
  doc.show(false);
  mock.timers.tick(HIDDEN_STREAM_GRACE_MS);
  assert.equal(hold.released(), false);
  answer('released');
  mock.timers.tick(HIDDEN_STREAM_GRACE_MS);
  assert.deepEqual(log, ['release', 'release']);
  assert.equal(hold.released(), true);
});

test('a stream opened in a tab already hidden is released too', () => {
  const doc = new Doc();
  doc.hidden = true;
  const { hold, log, answer } = setup(doc);
  answer('none');
  mock.timers.tick(HIDDEN_STREAM_GRACE_MS);
  assert.equal(hold.released(), false);
  answer('released');
  hold.opened();
  mock.timers.tick(HIDDEN_STREAM_GRACE_MS);
  assert.deepEqual(log, ['release', 'release']);
  assert.equal(hold.released(), true);
});

test('what the view left is not resumed, and a disposed hold does nothing', () => {
  const { doc, hold, log } = setup();
  doc.show(false);
  mock.timers.tick(HIDDEN_STREAM_GRACE_MS);
  hold.forget();
  doc.show(true);
  assert.deepEqual(log, ['release']);
  doc.show(false);
  hold.dispose();
  mock.timers.tick(HIDDEN_STREAM_GRACE_MS * 2);
  doc.show(true);
  assert.deepEqual(log, ['release']);
});

test('a resume still on its way is not started twice', async () => {
  const doc = new Doc();
  let resumes = 0;
  let done: () => void = () => {};
  holdWhileVisible({
    release: () => 'released',
    resume: () => { resumes++; return new Promise<void>((resolve) => { done = resolve; }); },
  }, doc);
  doc.show(false);
  mock.timers.tick(HIDDEN_STREAM_GRACE_MS);
  doc.show(true);
  doc.show(false);
  doc.show(true);
  assert.equal(resumes, 1);
  done();
});
