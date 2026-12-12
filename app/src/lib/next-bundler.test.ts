/**
 * `next build` and the custom server select their bundler separately, so both
 * are pinned to Turbopack here to keep development and production consistent.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import next from 'next';

function majorMinor(version: string): string {
  return version.replace(/^[~^]/, '').split('.').slice(0, 2).join('.');
}

test('node_modules resolves the Next that package.json pins', () => {
  const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
  const pinned = pkg.dependencies.next ?? '';
  const installed = (JSON.parse(readFileSync(join(process.cwd(), 'node_modules', 'next', 'package.json'), 'utf8')) as { version: string }).version;
  assert.equal(
    majorMinor(installed),
    majorMinor(pinned),
    `node_modules holds next ${installed} but package.json pins ${pinned}: install the app's dependencies before reading the tests below`,
  );
});

function turbopackAfter(options: { webpack?: boolean; turbopack?: boolean }): string | undefined {
  const before = process.env.TURBOPACK;
  delete process.env.TURBOPACK;
  try {
    next({ dev: false, dir: process.cwd(), ...options });
    return process.env.TURBOPACK;
  } finally {
    if (before === undefined) delete process.env.TURBOPACK;
    else process.env.TURBOPACK = before;
  }
}

test('a custom server without a bundler flag gets Turbopack', () => {
  assert.ok(turbopackAfter({}), 'Next no longer selects Turbopack by default: this pin can go');
});

// `turbopack: false` reads like an opt-out but is not one: `createServer` only
// tests the flag for truthiness, then falls back to `TURBOPACK=auto` unless
// `webpack` is set (`next/dist/server/next.js`, `createServer`).
test('turbopack: false is not an opt-out, Turbopack stays selected', () => {
  assert.ok(turbopackAfter({ turbopack: false }));
});

test('a custom server created with turbopack: true selects Turbopack', () => {
  assert.ok(turbopackAfter({ turbopack: true }));
});

test('server.ts and the build script both ask for Turbopack', () => {
  const server = readFileSync(join(process.cwd(), 'src', 'server.ts'), 'utf8');
  assert.match(server, /next\(\{[^}]*turbopack: true/);
  const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  assert.match(pkg.scripts.build ?? '', /^next build --turbopack\b/);
});
