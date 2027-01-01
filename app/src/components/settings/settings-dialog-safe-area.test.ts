/**
 * Issue #401: below the sm breakpoint SettingsDialogFrame goes fullscreen
 * (h-[100dvh]), so its header sits flush against the top edge. In a
 * standalone iOS PWA that edge is the status bar / Dynamic Island, not a
 * Safari chrome that would have offset it on its own: the header needs a
 * safe-area-aware top padding to keep its close cross reachable.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const source = readFileSync(fileURLToPath(new URL('./settings-dialog.tsx', import.meta.url)), 'utf8');

test('the header of the dialog pads for env(safe-area-inset-top)', () => {
  const headers = [...source.matchAll(/<header className="([^"]*)">/g)].map((m) => m[1] ?? '');
  assert.equal(headers.length, 1, 'one header, over every page');
  for (const header of headers) {
    assert.match(header, /pt-\[max\([^)]*env\(safe-area-inset-top\)[^)]*\)\]/, 'its top padding grows with the safe area');
    assert.doesNotMatch(header, /\bpy-\d/, 'no plain py-* utility fighting the dedicated pt-[...] for the same property');
  }
});
