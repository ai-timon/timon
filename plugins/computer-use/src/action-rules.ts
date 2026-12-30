import type { ComputerActionRule } from '../../../orchestrator/src/system-api/computer.js';

type Decision = ComputerActionRule['decision'];
type Shortcut = { name: string; key: string; modifiers: string[] };

const MODIFIER: Readonly<Record<string, string>> = {
  ctrl: 'ctrl', control: 'ctrl', alt: 'alt', option: 'alt', opt: 'alt', shift: 'shift',
  meta: 'meta', cmd: 'meta', command: 'meta', super: 'meta', win: 'meta', windows: 'meta',
};
const KEY_ALIAS: Readonly<Record<string, string>> = {
  return: 'enter', esc: 'escape', del: 'delete', bksp: 'backspace', pgup: 'pageup', page_up: 'pageup',
  pgdn: 'pagedown', page_down: 'pagedown', arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right',
};
const NAVIGATION = new Set(['escape', 'tab', 'up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown']);
const KNOWN_KEYS = new Set([...NAVIGATION, 'enter', 'space', 'backspace', 'delete']);
const COMMON_SHORTCUTS = new Set(['a', 'b', 'c', 'f', 'i', 'n', 'q', 's', 'u', 'v', 'w', 'x', 'z', 'backspace', 'delete']);
const SHARED_ALLOWED_COMMANDS = new Set([
  'status', 'screenshot', 'list_windows', 'cursor_position', 'wait', 'wait_for', 'a11y_tree',
  'move', 'scroll', 'type', 'focus_window', 'open_app',
]);

function shortcutOf(raw: unknown): Shortcut | null {
  if (typeof raw !== 'string') return null;
  const parts = raw.toLowerCase().split('+').map((part) => part.trim());
  if (parts.length >= 2 && parts.at(-1) === '' && parts.at(-2) === '') parts.splice(-2, 2, '+');
  const modifiers: string[] = [];
  let key = '';
  for (const part of parts) {
    if (Object.hasOwn(MODIFIER, part)) modifiers.push(MODIFIER[part]!);
    else if (key || !part) return null;
    else key = Object.hasOwn(KEY_ALIAS, part) ? KEY_ALIAS[part]! : part;
  }
  if (!KNOWN_KEYS.has(key) && !/^(?:[a-z0-9`=\-\[\];',./+]|f(?:[1-9]|1[0-2]))$/.test(key)) return null;
  const ordered = [...new Set(modifiers)].sort();
  return { name: [...ordered, key].join('+'), key, modifiers: ordered };
}

function ruleFor(command: string, args: Record<string, unknown>, rules: readonly ComputerActionRule[], shortcut?: string): Decision | undefined {
  return rules.find((r) => r.command === command
    && (r.action === undefined || r.action === args.action)
    && (r.shortcut === undefined || shortcutOf(r.shortcut)?.name === shortcut))?.decision;
}

const STRICTNESS: Readonly<Record<Decision, number>> = { allow: 0, confirm: 1, deny: 2 };

/** The keys a typed text presses: the system turns a line break, a tab or a lone space into the same events as the keys. */
function keysTyped(text: unknown): string[] {
  if (typeof text !== 'string') return [];
  return [
    ...(/[\r\n]/.test(text) ? ['enter'] : []),
    ...(text.includes('\t') ? ['tab'] : []),
    ...(/^[ \t]*$/.test(text) && text.includes(' ') ? ['space'] : []),
  ];
}

/** What the person wrote about this action (`computerUse.actionRules`, empty by default), or null when no rule names it. */
function writtenDecision(command: string, args: Record<string, unknown>, rules: readonly ComputerActionRule[]): Decision | null {
  if (command === 'key') {
    const shortcut = shortcutOf(args.keys);
    const named = rules.filter((r) => r.command === 'key' && r.shortcut !== undefined);
    // Told apart from a rule's shortcut or refused: a key read wrong must not slip past the rule that names it.
    if (named.length > 0 && (!shortcut || named.some((r) => !shortcutOf(r.shortcut)))) return 'deny';
    return ruleFor(command, args, rules, shortcut?.name) ?? null;
  }
  const found = [ruleFor(command, args, rules)];
  // A rule about a key holds for the text that presses it.
  if (command === 'type') found.push(...keysTyped(args.text).map((key) => ruleFor('key', {}, rules, key)));
  return found.reduce<Decision | null>((strictest, next) => (
    next !== undefined && (strictest === null || STRICTNESS[next] > STRICTNESS[strictest]) ? next : strictest
  ), null);
}

/**
 * What an action no rule names gets on a shared computer: its person is not the one who set this agent's level,
 * so what cannot be judged from here is refused, and what may activate something is confirmed.
 */
function sharedDefault(command: string, args: Record<string, unknown>): Decision {
  if (command !== 'key') {
    if (command === 'minimize_timon') return 'confirm';
    // A coordinate, mark or element ID does not tell us what activating or changing it will do.
    if (command === 'a11y_action') return args.action === 'focus' || args.action === 'scroll_into_view' ? 'allow' : 'deny';
    // Native typing can translate these into the same key events as Enter and Space.
    if (command === 'type' && typeof args.text === 'string' && /[\r\n]|^[ \t]* [ \t]*$/.test(args.text)) return 'confirm';
    return SHARED_ALLOWED_COMMANDS.has(command) ? 'allow' : 'deny';
  }
  const shortcut = shortcutOf(args.keys);
  if (!shortcut) return 'deny';
  const { key, modifiers } = shortcut;
  if (modifiers.length === 0) {
    // Space can press a focused button, arrows can change a selection, and a letter can be an accelerator.
    if (key === 'tab') return 'allow';
    return /^f\d+$/.test(key) ? 'deny' : 'confirm';
  }
  if (modifiers.length === 1 && modifiers[0] === 'shift') {
    if (key === 'tab') return 'allow';
    if (NAVIGATION.has(key) || key.length === 1) return 'confirm';
  }
  if (modifiers.length === 1 && (modifiers[0] === 'ctrl' || modifiers[0] === 'meta')) {
    if (COMMON_SHORTCUTS.has(key)) return 'confirm';
  }
  if (shortcut.name === 'alt+f4' || shortcut.name === 'meta+shift+delete') return 'confirm';
  return 'deny';
}

/**
 * Whether an agent whose level covers this action may do it now. A written rule always wins, the first that
 * matches. With none, the person's choice of the level is the answer on their own computer: allowed, with no
 * question on the way. `shared`: the computer driven is another machine's.
 */
export function computerActionDecision(command: string, args: Record<string, unknown>, rules: readonly ComputerActionRule[], shared = false): Decision {
  return writtenDecision(command, args, rules) ?? (shared ? sharedDefault(command, args) : 'allow');
}
