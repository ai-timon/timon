/**
 * Masks the vault values a workflow node injected (`http` headers, `script`
 * environment) in what comes back from the service or the program, before
 * anything is cut or stored.
 *
 * `redactDeep` alone skips values under its length threshold, because it
 * compares the whole vault with ordinary prose. Here the few values this node
 * was handed are known, so each one is replaced whatever its length.
 */
import { redactDeep } from '../secrets/redact.js';

/** What each two-character JSON escape stands for, by its second character. */
const SHORT_ESCAPES: Record<string, string> = {
  '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t',
};
const HEX4 = /^[0-9a-fA-F]{4}$/;

/**
 * Where `value`, written inside a JSON string, ends in `text` when it starts at
 * `start`; -1 when it does not. Serializers differ on what they escape (`\/`,
 * `\u00e9`, `\u002B`), so every character is accepted in each form JSON allows,
 * instead of comparing with the output of `JSON.stringify` alone. Not a RegExp:
 * one built from a long key overflows the engine's stack.
 */
function escapedEnd(text: string, start: number, value: string): number {
  let at = start;
  for (let i = 0; i < value.length; i += 1) {
    if (text[at] !== '\\') {
      if (text[at] !== value[i]) return -1;
      at += 1;
    } else if (text[at + 1] === 'u') {
      const hex = text.slice(at + 2, at + 6);
      if (!HEX4.test(hex) || Number.parseInt(hex, 16) !== value.charCodeAt(i)) return -1;
      at += 6;
    } else {
      if (SHORT_ESCAPES[text[at + 1] ?? ''] !== value[i]) return -1;
      at += 2;
    }
  }
  return at;
}

function replaceEscaped(text: string, value: string, marker: string): string {
  // Without a backslash nothing is escaped: the literal replacement is enough.
  if (!text.includes('\\')) return text;
  let out = '';
  let kept = 0;
  for (let at = 0; at < text.length;) {
    const end = escapedEnd(text, at, value);
    if (end === -1) { at += 1; continue; }
    out += text.slice(kept, at) + marker;
    kept = at = end;
  }
  return out + text.slice(kept);
}

/**
 * Replaces every injected value, as is or JSON-escaped, by `[secret NAME]`,
 * then applies the vault-wide redaction. Longest value first: a secret that
 * contains another one is replaced whole. The escaped form goes before the
 * literal one, which can match inside it and leave a piece behind.
 */
export function scrubText(text: string, secrets: Record<string, string>): string {
  let out = text;
  for (const [name, value] of Object.entries(secrets).sort(([, a], [, b]) => b.length - a.length)) {
    if (value.length === 0) continue;
    const marker = `[secret ${name}]`;
    out = replaceEscaped(out, value, marker).split(value).join(marker);
  }
  return redactDeep(out);
}

/** `scrubText` on every string of a parsed JSON value, object keys included. */
export function scrubJson(value: unknown, secrets: Record<string, string>): unknown {
  if (typeof value === 'string') return scrubText(value, secrets);
  if (Array.isArray(value)) return value.map((item) => scrubJson(item, secrets));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [scrubText(key, secrets), scrubJson(item, secrets)]));
}
