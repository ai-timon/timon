/**
 * Timon's own windows under the "protected" level of computer use: what an agent may see and touch there.
 *
 * The usual paths (the real pointer, Cua Driver) cannot tell a chat bubble from an Allow button, so they keep
 * refusing any window that shows Timon. This one goes through the page itself, and only for a page this app draws:
 *
 * - the interface declares its regions with `data-computer-access`: `act`, `see` or `none`. What declares nothing
 *   is `none`: a screen nobody thought about is refused, not opened;
 * - before an input, the page's guard (preload.cts) says what lies under the point or holds the keyboard, then
 *   judges every event again as it lands: a card that appears in between does not get the click;
 * - a capture is taken with everything but `act` and `see` painted out, and is kept only if it carries the marker
 *   the covering style paints: a picture taken before the style reached the screen is thrown away.
 *
 * This file imports no Electron: the pages are handed to it, so its decisions run under test.
 */
import { ComputerCommandError, type MouseButton } from './computer-use-protocol.js';
import { parseKeys, type ParsedKeys } from './computer-use-input.js';

/** The attribute of the interface (app/src/lib/computer-access.ts) and the version of the contract its root carries. */
export const TIMON_ACCESS_ATTRIBUTE = 'data-computer-access';
export const TIMON_GUARD_VERSION = '1';

export const TIMON_GUARD_CHANNEL = 'timon:computer-guard';
export const TIMON_GUARD_REPLY_CHANNEL = 'timon:computer-guard-reply';

/** What the guard is asked. Points are fractions of the page's width and height: no zoom to convert here. */
export type GuardRequest =
  | { op: 'point'; x: number; y: number; need: 'act' | 'see' }
  | { op: 'arm'; points: readonly { x: number; y: number }[] }
  | { op: 'keys' | 'arm-keys'; typing: boolean }
  | { op: 'disarm' }
  | { op: 'painted' };
/** `unidentified`: no page of this Timon that declares its regions. `reserved`: a region kept to the person. */
export type GuardAnswer = { ok: boolean; reason?: 'unidentified' | 'reserved' | 'not-editable'; blocked?: boolean };

export type SurfaceEvent =
  | { type: 'mouseMove' | 'mouseDown' | 'mouseUp'; x: number; y: number; button?: MouseButton; clickCount?: number; modifiers?: string[] }
  | { type: 'mouseWheel'; x: number; y: number; deltaX: number; deltaY: number; canScroll: true }
  | { type: 'keyDown' | 'keyUp' | 'char'; keyCode: string; modifiers?: string[] };

export interface SurfacePicture {
  size(): { width: number; height: number };
  /** The colour of one pixel of the picture. */
  pixel(x: number, y: number): { r: number; g: number; b: number } | null;
  /** The picture at this width at most, encoded. */
  encode(maxWidth: number): { data: Buffer; mimeType: string; width: number; height: number } | null;
}

/** One interface page on screen in a window of this app. */
export interface TimonPage {
  /** The window's number for the system: an HWND, an X11 window or a CGWindowID. */
  windowId: string;
  title: string;
  /** Its window has the keyboard. */
  focused: boolean;
  /** It shows this computer's own Timon, at the address the configuration gives. */
  local(): boolean;
  size(): { width: number; height: number };
  /** Where the page starts on the screen, in points: the agent's pointer is drawn there, over what it shows. */
  place(): { x: number; y: number };
  /** Another native view (the built-in browser, its bubble) is drawn over this point of the page. */
  covered(x: number, y: number): boolean;
  guard(request: GuardRequest): Promise<GuardAnswer>;
  /** Adds a style no rule of the page can override; answers how to take it off. */
  cover(css: string): Promise<() => Promise<void>>;
  picture(): Promise<SurfacePicture | null>;
  send(event: SurfaceEvent): void;
  insertText(text: string): Promise<void>;
  focus(): void;
}

export type SurfaceAction =
  | { kind: 'move'; x: number; y: number }
  | { kind: 'click'; x: number; y: number; button: MouseButton; count: 1 | 2 }
  | { kind: 'drag'; fromX: number; fromY: number; toX: number; toY: number }
  | { kind: 'scroll'; x: number; y: number; deltaX: number; deltaY: number }
  | { kind: 'type'; text: string }
  | { kind: 'key'; keys: string };

/** The marker's colour: read back from the picture, so nothing else of the page may paint it in that corner. */
const MARKER = { r: 255, g: 0, b: 254 };
const MARKER_SIZE = 6;

const OPEN = `:is([${TIMON_ACCESS_ATTRIBUTE}="act"],[${TIMON_ACCESS_ATTRIBUTE}="see"])`;
const CLOSED = `[${TIMON_ACCESS_ATTRIBUTE}="none"]`;
const PAINTED_OUT = '{opacity:0!important;transition:none!important;animation:none!important}';
/**
 * Paints out what the agent may not see. Opacity rather than `visibility`, which would take the keyboard away from
 * the field the person is typing in. An undeclared element goes too, unless it only wraps a declared one.
 */
export const COVER_CSS = [
  `${CLOSED},${CLOSED} *${PAINTED_OUT}`,
  `body *:not(${OPEN}):not(${OPEN} *):not(:has(${OPEN}))${PAINTED_OUT}`,
  `iframe,object,embed,webview,input[type="password"]${PAINTED_OUT}`,
  'html::after{content:""!important;display:block!important;position:fixed!important;left:0!important;top:0!important;'
  + `width:${MARKER_SIZE}px!important;height:${MARKER_SIZE}px!important;z-index:2147483647!important;opacity:1!important;`
  + `background:rgb(${MARKER.r},${MARKER.g},${MARKER.b})!important;pointer-events:none!important}`,
].join('\n');

const CAPTURE_TRIES = 4;
/** Edits of the field that holds the keyboard; any other combination is a command of the app or of the window. */
const EDIT_KEYS = new Set(['a', 'c', 'v', 'x', 'z']);
/** The names Electron takes, by the names `parseKeys` gives. */
const KEY_CODES: Readonly<Record<string, string>> = {
  enter: 'Enter', tab: 'Tab', escape: 'Escape', space: 'Space', backspace: 'Backspace', delete: 'Delete',
  up: 'Up', down: 'Down', left: 'Left', right: 'Right', home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown',
};
/** The character a key also types: without it Enter presses no button and Space writes nothing. */
const KEY_CHARS: Readonly<Record<string, string>> = { enter: '\r', space: ' ' };

/** Refusals of this path. The daemon passes their text on: each says what the agent can do instead. */
export function timonReserved(why: 'reserved' | 'unidentified' | 'capture' | 'keys' | 'not-editable'): ComputerCommandError {
  const text = {
    reserved: 'That part of Timon is reserved for the user: cards that ask for a permission or an answer, permission modes, computer-use rules, secrets, accounts, '
      + 'tokens, remote access, dialogs and what you would write in their place. Tell them where to click, never look for another way in.',
    unidentified: 'What this Timon window shows could not be identified for certain, so the action is refused. Only a window of the Timon desktop app on this computer, showing '
      + 'its own interface, can be worked in; a Timon page in a browser never can. Guide the user with words instead.',
    capture: 'Take a screenshot of the Timon window first (computer_screenshot with its windowId), then act in the pixels of that capture. In Timon you work from screenshots and '
      + 'coordinates only: no marks, no accessibility tree, no real pointer. If Timon is only in front of the window you need, name that window instead '
      + '(a screenshot with its windowId, or computer_focus_window).',
    keys: 'In Timon only the left button, plain keys and the editing shortcuts (select all, copy, paste, cut, undo) are accepted.',
    'not-editable': 'No text field of Timon that you may write in has the keyboard: click one first.',
  }[why];
  return new ComputerCommandError(text, 403, 'computer_timon_protected');
}

function refusalOf(answer: GuardAnswer): ComputerCommandError {
  return timonReserved(answer.reason === 'reserved' || answer.reason === 'not-editable' ? answer.reason : 'unidentified');
}

/** A window id as the callers write it: the bare number, or `pid:number` on macOS. */
export function sameWindow(page: Pick<TimonPage, 'windowId'>, id: string): boolean {
  return id.split(':').at(-1) === page.windowId;
}

const close = (a: number, b: number): boolean => Math.abs(a - b) <= 24;

/** Whether the picture was taken with the covering style on screen. */
function isCovered(picture: SurfacePicture): boolean {
  const seen = picture.pixel(1, 1);
  return !!seen && close(seen.r, MARKER.r) && close(seen.g, MARKER.g) && close(seen.b, MARKER.b);
}

/** The page as the agent may see it. Refused rather than shown when the covering cannot be proved. */
export async function captureTimon(page: TimonPage, maxWidth: number): Promise<{ data: Buffer; mimeType: string; width: number; height: number }> {
  if (!page.local()) throw timonReserved('unidentified');
  const uncover = await page.cover(COVER_CSS);
  try {
    for (let tries = 0; tries < CAPTURE_TRIES; tries++) {
      const ready = await page.guard({ op: 'painted' });
      if (!ready.ok) throw refusalOf(ready);
      const picture = await page.picture();
      const shot = picture && isCovered(picture) ? picture.encode(maxWidth) : null;
      if (shot) return shot;
    }
  } finally {
    await uncover().catch(() => { /* the page went away meanwhile, its style with it */ });
  }
  throw timonReserved('unidentified');
}

const inside = (value: number): boolean => Number.isFinite(value) && value >= 0 && value < 1;

/**
 * Whether `action` may land where it aims, read from the page; throws otherwise. Coordinates are fractions of the
 * page. Run before a confirmation card as well: nobody is asked to approve what would be refused.
 */
export async function judgeTimonAction(page: TimonPage, action: SurfaceAction): Promise<void> {
  if (!page.local()) throw timonReserved('unidentified');
  if (action.kind === 'type' || action.kind === 'key') {
    if (action.kind === 'key') keyEvents(action.keys);
    const answer = await page.guard({ op: 'keys', typing: action.kind === 'type' });
    if (!answer.ok) throw refusalOf(answer);
    return;
  }
  // The right button opens a native menu and the middle one a window: neither is a region the page can judge.
  if (action.kind === 'click' && action.button !== 'left') throw timonReserved('keys');
  for (const point of pointsOf(action)) {
    if (!inside(point.x) || !inside(point.y)) throw timonReserved('unidentified');
    const { width, height } = page.size();
    if (page.covered(point.x * width, point.y * height)) throw timonReserved('unidentified');
    const answer = await page.guard({ op: 'point', ...point, need: action.kind === 'move' || action.kind === 'scroll' ? 'see' : 'act' });
    if (!answer.ok) throw refusalOf(answer);
  }
}

function pointsOf(action: Exclude<SurfaceAction, { kind: 'type' | 'key' }>): { x: number; y: number }[] {
  return action.kind === 'drag' ? [{ x: action.fromX, y: action.fromY }, { x: action.toX, y: action.toY }] : [{ x: action.x, y: action.y }];
}

const ELECTRON_MODIFIER: Readonly<Record<ParsedKeys['modifiers'][number], string>> = { meta: 'meta', ctrl: 'control', alt: 'alt', shift: 'shift' };

/** The events of a key, or a refusal: an app or window command never goes through. */
export function keyEvents(keys: string): SurfaceEvent[] {
  const { key, modifiers } = parseKeys(keys);
  const plain = modifiers.every((modifier) => modifier === 'shift');
  const edit = modifiers.length === 1 && (modifiers[0] === 'ctrl' || modifiers[0] === 'meta') && EDIT_KEYS.has(key);
  const code = KEY_CODES[key] ?? (key.length === 1 ? key : null);
  if (!code || !(plain || edit)) throw timonReserved('keys');
  const held = modifiers.length ? { modifiers: modifiers.map((modifier) => ELECTRON_MODIFIER[modifier]) } : {};
  const typed = edit ? undefined : KEY_CHARS[key] ?? (key.length === 1 ? (modifiers.includes('shift') ? key.toUpperCase() : key) : undefined);
  return [
    { type: 'keyDown', keyCode: code, ...held },
    ...(typed === undefined ? [] : [{ type: 'char' as const, keyCode: typed, ...held }]),
    { type: 'keyUp', keyCode: code, ...held },
  ];
}

/** Carries the action out in the page, its guard armed from the check to the last event. */
export async function actInTimon(page: TimonPage, action: SurfaceAction): Promise<void> {
  await judgeTimonAction(page, action);
  const { width, height } = page.size();
  const at = (x: number, y: number) => ({ x: Math.round(x * width), y: Math.round(y * height) });
  if (action.kind === 'move') { page.send({ type: 'mouseMove', ...at(action.x, action.y) }); return; }
  if (action.kind === 'scroll') {
    // Electron's wheel is the content's movement: the opposite of what the agent asks for.
    page.send({ type: 'mouseWheel', ...at(action.x, action.y), deltaX: -action.deltaX, deltaY: -action.deltaY, canScroll: true });
    return;
  }
  const armed = await page.guard(action.kind === 'type' || action.kind === 'key'
    ? { op: 'arm-keys', typing: action.kind === 'type' } : { op: 'arm', points: pointsOf(action) });
  let blocked = false;
  try {
    if (!armed.ok) throw refusalOf(armed);
    switch (action.kind) {
      case 'click': {
        const point = at(action.x, action.y);
        page.send({ type: 'mouseMove', ...point });
        for (let count = 1; count <= action.count; count++) {
          page.send({ type: 'mouseDown', ...point, button: action.button, clickCount: count });
          page.send({ type: 'mouseUp', ...point, button: action.button, clickCount: count });
        }
        break;
      }
      case 'drag': {
        const from = at(action.fromX, action.fromY);
        const to = at(action.toX, action.toY);
        page.send({ type: 'mouseMove', ...from });
        page.send({ type: 'mouseDown', ...from, button: 'left', clickCount: 1 });
        for (const step of [0.1, 0.5, 1]) {
          page.send({ type: 'mouseMove', x: Math.round(from.x + (to.x - from.x) * step), y: Math.round(from.y + (to.y - from.y) * step), modifiers: ['leftButtonDown'] });
        }
        page.send({ type: 'mouseUp', ...to, button: 'left', clickCount: 1 });
        break;
      }
      case 'type': await page.insertText(action.text); break;
      case 'key': for (const event of keyEvents(action.keys)) page.send(event); break;
    }
  } finally {
    // Always: the guard also holds back the person's own clicks on a reserved region while it is armed.
    blocked = (await page.guard({ op: 'disarm' })).blocked === true;
  }
  if (blocked) throw timonReserved('reserved');
}
