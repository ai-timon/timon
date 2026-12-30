import assert from 'node:assert/strict';
import test from 'node:test';
import { followsThreadEnd, FOLLOW_RESUME, threadSeen, type ThreadBox, type ThreadSeen } from './chat-follow';

// A thread pinned to its end: 2000 px of content in an 800 px box.
const client = 800;
const pinned: ThreadSeen = { top: 1200, height: 2000, client };
const box = (scrollTop: number, scrollHeight: number, clientHeight = client): ThreadBox => ({ scrollTop, scrollHeight, clientHeight });

test('a small move up while the answer streams releases the thread', () => {
  // A streamed frame added 30 px, the reader went up one wheel notch. 130 px
  // from the end: the old 160 px rule still called that "followed" and pinned
  // it back down at the next frame.
  assert.equal(followsThreadEnd(true, pinned, box(1100, 2030)), false);
  // Two arrow-key steps.
  assert.equal(followsThreadEnd(true, pinned, box(1196, 2000)), false);
  // Far up (the scrollbar, a jump to a quoted message): released too.
  assert.equal(followsThreadEnd(true, pinned, box(100, 2000)), false);
});

test('a slow trackpad, one or two pixels from the end, releases the thread', () => {
  // Still "at the end" by distance: checked first, the end won, the next
  // frame's pin undid the pixel, and the reader never left.
  assert.equal(followsThreadEnd(true, pinned, box(1199, 2000)), false);
  assert.equal(followsThreadEnd(true, pinned, box(1198, 2000)), false);
  assert.equal(followsThreadEnd(true, pinned, box(1199, 2003)), false);
  // A fraction of a pixel is rounding, not the reader.
  assert.equal(followsThreadEnd(true, pinned, box(1199.5, 2000)), true);
});

test('a move up is measured from the last pin, not from an older scroll event', () => {
  // Pinned at 1230 after the thread grew; the reader went up 20 px, then the
  // thread grew again. From the previous scroll event (1200) that reads as a
  // move down; from the pin it is the move up it was.
  const afterPin: ThreadSeen = { top: 1230, height: 2030, client };
  assert.equal(followsThreadEnd(true, afterPin, box(1210, 2060)), false);
});

test('the thread growing below the reader keeps following', () => {
  assert.equal(followsThreadEnd(true, pinned, box(1200, 2040)), true);
  assert.equal(followsThreadEnd(true, pinned, box(1200, 4000)), true);
});

test('the browser clamping the position is not a move up', () => {
  // The answer replaced by a shorter final message: the position goes up to
  // the new end.
  assert.equal(followsThreadEnd(true, pinned, box(1000, 1800)), true);
  // A block above folded by 60 px while 20 px streamed in (anchoring is off
  // while the thread follows, so the position is only clamped).
  assert.equal(followsThreadEnd(true, pinned, box(1160, 1960)), true);
  // The box got taller (the phone keyboard closing, a card above the composer
  // leaving): the end comes up to meet it.
  assert.equal(followsThreadEnd(true, pinned, box(1100, 2000, 900)), true);
  // A reader who had gone up and is clamped to the end follows again.
  assert.equal(followsThreadEnd(false, { top: 900, height: 2000, client }, box(900, 1700)), true);
});

test('a move up beyond a clamp is still the reader', () => {
  // The box grew 2 px (the end came up 2 px) and the reader went up 2 px in
  // the same reading: excused as a whole, it was pinned back.
  assert.equal(followsThreadEnd(true, pinned, box(1196, 2000, 802)), false);
  // The thread got 3 px shorter and the reader went up 2 px.
  assert.equal(followsThreadEnd(true, pinned, box(1195, 1997)), false);
});

test('at a fractional zoom, a position settling on a device pixel is not a move', () => {
  // 80 % in the desktop app: a device pixel is 1.25 px. A pin written at 1200
  // reads 1199.44 a frame later.
  assert.equal(followsThreadEnd(true, pinned, box(1199.44, 2000), 0.8), true);
  assert.equal(followsThreadEnd(true, pinned, box(1198.75, 2000), 0.8), false, 'one device pixel up');
  assert.equal(followsThreadEnd(true, pinned, box(1198, 2000), 0.8), false);
  // At 100 %, one pixel up is the reader.
  assert.equal(followsThreadEnd(true, pinned, box(1199, 2000), 1), false);
});

test('coming down to the end follows again, a fraction of a pixel aside', () => {
  assert.equal(followsThreadEnd(false, { top: 1000, height: 2000, client }, box(1199.5, 2000)), true);
  assert.equal(followsThreadEnd(false, { top: 1000, height: 2000, client }, box(1200, 2000)), true);
});

test('a pixel up stays released while the reader stays there', () => {
  // Every read without a move or a clamp, a pin about to follow it: one pixel
  // from the end is still where the reader chose to be.
  let following = true;
  let seen = pinned;
  const read = (b: ThreadBox) => { following = followsThreadEnd(following, seen, b); seen = threadSeen(b); return following; };
  assert.equal(read(box(1199, 2000)), false, 'one pixel up');
  assert.equal(read(box(1199, 2000)), false, 'no move, one pixel from the end');
  assert.equal(read(box(1199, 2000)), false);
  assert.equal(read(box(1199, 2030)), false, 'the answer grows below');
  assert.equal(read(box(1229, 2030)), true, 'back down to the end');
});

test('the iOS rubber band past the end, and its spring back, are the end', () => {
  const seen = threadSeen(box(1240, 2000));
  assert.equal(seen.top, 1200, 'held at the end');
  assert.equal(followsThreadEnd(true, seen, box(1200, 2000)), true);
  assert.equal(followsThreadEnd(true, pinned, box(1260, 2000)), true);
});

test('coming back down close to the end follows again, a small move down further up does not', () => {
  const up: ThreadSeen = { top: 900, height: 2400, client };
  // 2400 - 800 - 1560 = 40 px from the end, coming down.
  assert.equal(followsThreadEnd(false, up, box(1560, 2400)), true);
  assert.equal(followsThreadEnd(false, up, box(2400 - client - FOLLOW_RESUME, 2400)), true);
  // A nudge down while re-reading, still well above the end: stays where it is.
  assert.equal(followsThreadEnd(false, up, box(910, 2400)), false);
  assert.equal(followsThreadEnd(false, up, box(2400 - client - FOLLOW_RESUME - 1, 2400)), false);
  // Within the margin but not coming down (the thread grew under a still reader): unchanged.
  assert.equal(followsThreadEnd(false, { top: 1580, height: 2400, client }, box(1580, 2410)), false);
});

test('without a move, the decision stands', () => {
  // Released, the thread grows: still released.
  assert.equal(followsThreadEnd(false, { top: 500, height: 2000, client }, box(500, 2600)), false);
  // Sent a message from up the thread (following set again): the pin is not undone.
  assert.equal(followsThreadEnd(true, { top: 500, height: 2000, client }, box(500, 2100)), true);
  // A box that got shorter (a card opening above the composer) is not a move.
  assert.equal(followsThreadEnd(true, pinned, box(1200, 2000, 500)), true);
});
