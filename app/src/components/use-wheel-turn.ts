'use client';

/**
 * The turn of one ring of the wheel of agents (the library's
 * `kit/product/agent-wheel-agents.tsx` and `agent-wheel-projects.tsx`): the
 * thumb drags it around the centre of its button, it runs on when thrown and always stops with
 * an agent in each place. The faces are placed by hand, not by React: a render
 * per frame would cost the phone its frames.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import { LONG_PRESS_MS } from '@/components/chat/chat-column-menu';
import { wheelPlace, wheelReach, wheelSpot, wheelTurnKept, type WheelRing, type WheelSpot } from '@/lib/phone-agents';
import type { PhoneHand } from '@/lib/phone-hand';

/** Below it a touch is a tap or a long press: the drift `useMenuPress` allows (px). */
const SLOP = 8;
/** Nearer the centre than this, a move says nothing of an angle (px). */
const HUB = 40;
/** How long a throw, and any other move of the wheel, takes to die down (ms). */
const THROW_MS = 260;
const SETTLE_MS = 110;
/** The last moves, which make the speed of a throw (ms), and what it may cover (places). */
const TRAIL_MS = 100;
const THROW_MAX = 12;
/** The browser makes the click up right after the finger left. */
const CLICK_MS = 400;

type Press = {
  id: number;
  x: number;
  y: number;
  at: number;
  onAgent: boolean;
  turning: boolean;
  trail: Array<{ at: number; turn: number }>;
};
type Run = { from: number; target: number; start: number; ms: number; thrown: boolean };

/** The person asks for less motion. */
export const still = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What is painted elsewhere (the list the "+" opens) still sends its React events up here. */
export const within = (event: { currentTarget: Element; target: EventTarget }): boolean =>
  event.target instanceof Node && event.currentTarget.contains(event.target);

export function useWheelTurn({ list, centre, hand, keys, ring, spots, glide = false, onTurn }: {
  /** Its children are the agents, at the centre of the wheel until they are placed. */
  list: RefObject<HTMLElement | null>;
  centre: { x: number; y: number };
  hand: PhoneHand;
  /** The agents, in order. */
  keys: readonly string[];
  ring: WheelRing;
  /** Where each one stands, for a ring whose places are not all the same size. */
  spots?: (turn: number) => readonly WheelSpot[];
  /** The list has a CSS transition, which makes every move that neither the finger nor a throw makes. */
  glide?: boolean;
  /** After each time they are placed. `moving`: by the finger or a throw, so no transition may run. */
  onTurn?: (turn: number, moving: boolean) => void;
}) {
  const { shown, step: degrees } = ring;
  const moving = useRef(false);
  const turn = useRef(0);
  const run = useRef<Run | null>(null);
  const frame = useRef(0);
  const press = useRef<Press | null>(null);
  /** Until when a click is the end of a drag, or of the touch that caught a thrown wheel. */
  const deafUntil = useRef(0);
  const deaf = useRef(false);
  const before = useRef<readonly string[] | null>(null);
  const count = keys.length;
  const now = useRef({ centre, hand, count, ring, spots, onTurn });
  now.current = { centre, hand, count, ring, spots, onTurn };

  const paint = useCallback(() => {
    const { hand: side, count: total, ring: on, spots: places, onTurn: told } = now.current;
    told?.(turn.current, moving.current);
    const own = places?.(turn.current);
    Array.from(list.current?.children ?? []).forEach((el, index) => {
      if (!(el instanceof HTMLElement)) return;
      const spot = own ? own[index] : wheelSpot(wheelPlace(index, turn.current, total, on.shown), total, side, on);
      if (!spot) return;
      el.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
      el.style.opacity = String(spot.opacity);
      el.style.pointerEvents = spot.opacity < 0.5 ? 'none' : '';
    });
  }, [list]);

  const stop = useCallback(() => {
    window.cancelAnimationFrame(frame.current);
    run.current = null;
  }, []);

  const goTo = useCallback((target: number, ms: number, thrown = false) => {
    stop();
    moving.current = thrown;
    if (still() || (glide && !thrown)) { moving.current = false; turn.current = target; paint(); return; }
    run.current = { from: turn.current, target, start: performance.now(), ms, thrown };
    const tick = () => {
      const going = run.current;
      if (!going) return;
      const left = (going.target - going.from) * Math.exp(-(performance.now() - going.start) / going.ms);
      const done = Math.abs(left) < 0.01;
      turn.current = done ? going.target : going.target - left;
      // Its last crawl no longer looks like a turn: a tap then opens an agent.
      if (Math.abs(left) < 0.15) going.thrown = false;
      if (done) moving.current = false;
      paint();
      if (done) run.current = null;
      else frame.current = window.requestAnimationFrame(tick);
    };
    frame.current = window.requestAnimationFrame(tick);
  }, [glide, paint, stop]);

  useEffect(() => () => { stop(); before.current = null; }, [stop]);

  const reveal = useCallback((index: number) => {
    const from = Math.round(run.current?.target ?? turn.current);
    const by = wheelReach(index, from, now.current.count, shown);
    if (by !== 0) goTo(from + by, SETTLE_MS);
  }, [goTo, shown]);

  /** By whole places, for a mouse wheel. */
  const turnBy = useCallback((places: number) => {
    if (now.current.count > shown) goTo(Math.round(run.current?.target ?? turn.current) + places, SETTLE_MS);
  }, [goTo, shown]);

  const names = keys.join('\n');
  useLayoutEffect(() => {
    const old = before.current;
    before.current = keys;
    if (old === null) {
      // It rolls into place: it says that it turns, and where to.
      if (count > shown && !glide && !still()) { turn.current = -0.6; goTo(0, 160); }
      return;
    }
    const kept = wheelTurnKept(old, keys, turn.current, shown);
    if (run.current) {
      run.current.from += kept - turn.current;
      run.current.target = count > shown ? run.current.target + kept - turn.current : 0;
    }
    turn.current = kept;
    // Added with the "+", which has the focus back: the person looks for it.
    const added = keys.findIndex((key) => !old.includes(key));
    if (added >= 0 && document.activeElement?.closest('[data-wheel-add]')) reveal(added);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `names` is `keys`, by value.
  }, [names]);

  // After every render: an agent added or gone moves the others.
  useLayoutEffect(() => { paint(); });

  const settle = () => goTo(Math.round(turn.current), SETTLE_MS);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (press.current || !within(event) || (event.pointerType === 'mouse' && event.button !== 0)) return;
    deaf.current = run.current?.thrown === true;
    deafUntil.current = 0;
    stop();
    press.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp,
      onAgent: (event.target as Element).closest('[data-phone-agent]') !== null,
      turning: false, trail: [],
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const held = press.current;
    if (!held || held.id !== event.pointerId) return;
    const { centre: at, hand: side, count: total } = now.current;
    if (!held.turning) {
      if (Math.hypot(event.clientX - held.x, event.clientY - held.y) <= SLOP) return;
      // A long press opened the menu of the agent under the finger.
      if (held.onAgent && event.timeStamp - held.at >= LONG_PRESS_MS) { press.current = null; settle(); return; }
      held.turning = true;
      deaf.current = true;
      moving.current = true;
      // The agent under the finger may leave the list before the finger does.
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } else if (total > shown) {
      const away = side === 'left' ? 1 : -1;
      const from = { x: away * (held.x - at.x), y: at.y - held.y };
      const to = { x: away * (event.clientX - at.x), y: at.y - event.clientY };
      if (Math.min(Math.hypot(from.x, from.y), Math.hypot(to.x, to.y)) > HUB) {
        const angle = Math.atan2(from.x * to.y - from.y * to.x, from.x * to.x + from.y * to.y);
        turn.current += (angle * 180) / Math.PI / degrees;
        paint();
      }
      held.trail = [...held.trail.filter((step) => event.timeStamp - step.at <= TRAIL_MS), { at: event.timeStamp, turn: turn.current }];
    }
    held.x = event.clientX;
    held.y = event.clientY;
  };

  const release = (event: PointerEvent<HTMLElement>, cancelled: boolean) => {
    const held = press.current;
    if (!held || held.id !== event.pointerId) return;
    press.current = null;
    if (deaf.current) deafUntil.current = Date.now() + CLICK_MS;
    if (now.current.count <= shown) { moving.current = false; return; }
    const first = held.trail.find((step) => event.timeStamp - step.at <= TRAIL_MS);
    const last = held.trail.at(-1);
    const speed = !cancelled && first && last && last.at > first.at ? (last.turn - first.turn) / (last.at - first.at) : 0;
    const run = Math.max(-THROW_MAX, Math.min(THROW_MAX, speed * THROW_MS));
    if (Math.abs(run) > 0.5 && !still()) goTo(Math.round(turn.current + run), THROW_MS, true);
    else settle();
  };

  return {
    reveal,
    turnBy,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: (event: PointerEvent<HTMLElement>) => release(event, false),
      onPointerCancel: (event: PointerEvent<HTMLElement>) => release(event, true),
      onClickCapture: (event: MouseEvent<HTMLElement>) => {
        // A click without a pointer comes from the keyboard or a screen reader.
        if (event.detail === 0 || !within(event) || Date.now() >= deafUntil.current) return;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}
