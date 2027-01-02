import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { groupedUsage, groupWindowsFor, interpretUsageResponse, usageShouldKeepPolling } from './account-usage';
import { AccountUsageStatus } from '@/components/account-usage-status';
import { UsageStrip } from '@/components/chat/composer';
import type { LiveStats } from '@/components/chat/chat-types';
import { setLocale } from './i18n';

const RESET = '2026-11-21T09:11:45Z';
const BEFORE_RESET = Date.parse(RESET) - 1;
const ANTIGRAVITY = {
  windows: {
    'Gemini Models (5h)': { utilization: 30, resets_at: RESET, group: 'Gemini Models' },
    'Gemini Models (weekly)': { utilization: 85, resets_at: null, group: 'Gemini Models' },
    'Claude and GPT models': { utilization: 50, resets_at: null, group: 'Claude and GPT models' },
    'Unavailable': null,
  },
  modelGroups: { 'gemini-neon': 'Gemini Models', 'claude-opus': 'Claude and GPT models' },
};

test('the windows of an account split into model groups are those of the model, or all when it is not placed', () => {
  const usage = groupedUsage(ANTIGRAVITY);
  const names = (model: string | null) => groupWindowsFor(usage, model, BEFORE_RESET).map((window) => window.name);
  assert.deepEqual(names('gemini-neon'), ['Gemini Models (5h)', 'Gemini Models (weekly)']);
  assert.deepEqual(names('claude-opus'), ['Claude and GPT models']);
  const every = ['Gemini Models (5h)', 'Gemini Models (weekly)', 'Claude and GPT models'];
  assert.deepEqual(names('unplaced'), every);
  assert.deepEqual(names('constructor'), every, 'a name every object carries is not a placed model');
  assert.deepEqual(names(null), every);
  assert.deepEqual(groupWindowsFor(undefined, 'gemini-neon'), []);
});

test('a group window keeps its reset time in seconds, and is back to 0 once it has passed', () => {
  const usage = groupedUsage(ANTIGRAVITY);
  const [short, weekly] = groupWindowsFor(usage, 'gemini-neon', BEFORE_RESET);
  assert.deepEqual([short?.utilization, short?.resetsAt], [30, Date.parse(RESET) / 1000]);
  assert.deepEqual([weekly?.utilization, weekly?.resetsAt], [85, 0], 'no reset time stated');
  const [reset, still] = groupWindowsFor(usage, 'gemini-neon', Date.parse(RESET));
  assert.deepEqual([reset?.utilization, reset?.resetsAt], [0, 0]);
  assert.equal(still?.utilization, 85);
});

test('an account with no model group has no grouped windows', () => {
  assert.equal(groupedUsage({ windows: { five_hour: { utilization: 10, resets_at: RESET } } }), undefined);
  assert.equal(groupedUsage({}), undefined);
});

test('the usage strip shows the model group of the conversation, and the usual caps as before', () => {
  setLocale('en');
  const strip = (rateLimits: LiveStats['rateLimits'], model: string, running: string | null = null) =>
    renderToStaticMarkup(React.createElement(UsageStrip, {
      model,
      liveStats: { model: running, lastContextTokens: 0, contextWindows: {}, totalIn: 0, totalOut: 0, rateLimits, extraUsage: null },
    }));
  const grouped = groupedUsage({
    ...ANTIGRAVITY,
    windows: {
      ...ANTIGRAVITY.windows,
      'Gemini Models (5h)': { utilization: 30, resets_at: new Date(Date.now() + 90 * 60_000).toISOString(), group: 'Gemini Models' },
    },
  });

  const gemini = strip({ grouped }, 'gemini-neon');
  assert.match(gemini, /Gemini Models \(5h\): <span class="text-foreground">30%<\/span>/);
  assert.match(gemini, /reset 1h/);
  assert.match(gemini, /Gemini Models \(weekly\): <span class="text-\[hsl\(var\(--warning\)\)\]">85%<\/span>/);
  assert.match(gemini, /title="limit shared by the models of the group Gemini Models"/);
  assert.doesNotMatch(gemini, /Claude and GPT models/);

  assert.match(strip({ grouped }, '', 'claude-opus'), /^(?!.*Gemini).*Claude and GPT models/, 'no model picked: the one that runs');
  assert.match(strip({ grouped }, 'unplaced'), /Gemini Models.*Claude and GPT models/, 'unknown group: every window');

  const claude = strip({ five_hour: { status: 'allowed', resetsAt: 0, utilization: 42 } }, 'opus');
  assert.match(claude, /5h cap: <span class="text-foreground">42%<\/span>/);
  assert.match(claude, /title="rolling 5-hour subscription limit"/);
  assert.equal(strip({}, 'opus'), '', 'nothing known: no strip');
});

test('200 connected=false is idle, not an error, and stops polling', () => {
  const view = interpretUsageResponse(200, {
    backend: 'claude',
    supported: true,
    connected: false,
    reason: 'not_signed_in',
  });
  assert.deepEqual(view, { kind: 'disconnected', backend: 'claude' });
  assert.equal(usageShouldKeepPolling(view), false);
});

test('503 stays an error even when the body repeats the login sentence', () => {
  const view = interpretUsageResponse(503, {
    backend: 'claude',
    error: 'No Claude Code OAuth session; run `/login` in the CLI and retry',
  });
  assert.equal(view.kind, 'error');
  if (view.kind !== 'error') return;
  assert.match(view.message, /OAuth session/);
  assert.equal(usageShouldKeepPolling(view), true);
});

test('200 supported=false is unsupported, 200 with usage is ok', () => {
  assert.equal(interpretUsageResponse(200, { backend: 'codex', supported: false, reason: 'none' }).kind, 'unsupported');
  assert.equal(interpretUsageResponse(200, {
    backend: 'claude',
    supported: true,
    connected: true,
    windows: {},
  }).kind, 'ok');
  assert.equal(usageShouldKeepPolling({ kind: 'ok' }), true);
  assert.equal(usageShouldKeepPolling({ kind: 'unsupported' }), true);
});

test('disconnected render is a status, 503 render is an alert', () => {
  setLocale('en');
  const idle = renderToStaticMarkup(React.createElement(AccountUsageStatus, {
    view: { kind: 'disconnected', backend: 'claude' },
    provider: { label: 'Claude', signInCommand: 'claude', signInThen: '/login' },
  }));
  assert.match(idle, /role="status"/);
  assert.doesNotMatch(idle, /role="alert"/);
  assert.doesNotMatch(idle, /text-destructive/);
  assert.match(idle, /Not signed in/);
  assert.match(idle, /Sign in to Claude from the CLI: run claude, then \/login/);

  const failed = renderToStaticMarkup(React.createElement(AccountUsageStatus, {
    view: { kind: 'error', message: 'oauth/usage 502: provider exploded' },
  }));
  assert.match(failed, /role="alert"/);
  assert.match(failed, /text-destructive/);
  assert.match(failed, /Usage unavailable/);
  assert.match(failed, /provider exploded/);
  assert.doesNotMatch(failed, /Not signed in/);
});

test('a signed-out Copilot points at copilot login (TIM-0050)', () => {
  setLocale('en');
  const idle = renderToStaticMarkup(React.createElement(AccountUsageStatus, {
    view: { kind: 'disconnected', backend: 'copilot' },
    provider: { label: 'GitHub Copilot', signInCommand: 'copilot login' },
  }));
  assert.match(idle, /copilot login/);
  assert.doesNotMatch(idle, /Claude/);
});

test('a signed-out subscription account points at its provider\'s page, not at the CLI (TODO #330)', () => {
  setLocale('en');
  for (const providers of ['full', 'accounts'] as const) {
    const shown = renderToStaticMarkup(React.createElement(AccountUsageStatus, {
      view: { kind: 'disconnected', backend: 'claude@k3f9a2b1c0' }, providers,
    }));
    assert.match(shown, /Providers/, providers);
    assert.doesNotMatch(shown, /\/login/, providers);
  }
  // Without the Providers screen, no path to a place the account cannot open.
  const hidden = renderToStaticMarkup(React.createElement(AccountUsageStatus, {
    view: { kind: 'disconnected', backend: 'claude@k3f9a2b1c0' }, providers: 'none',
  }));
  assert.doesNotMatch(hidden, /Providers|Settings/);
  assert.match(hidden, /administrator/);
});
