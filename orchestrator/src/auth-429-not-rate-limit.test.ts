import './test-home.js';
/**
 * A failed sign-in answered with HTTP 429 is not a quota (issue #598): read as
 * one, it sidelined a healthy backend for hours and moved the conversation to
 * another one, while only a new sign-in could help. Real quota messages, with
 * the same number, still are.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { bestRateLimit, isRateLimitText, rateLimitFromEvent } = await import('./rate-limit.js');
const { classifyTurnFailure } = await import('./turn-retry.js');

const failed = (fields: Record<string, unknown>) => rateLimitFromEvent('result', { is_error: true, ...fields });

const AUTH_429 = [
  'HTTP 429 … no Claude subscription login found',
  'The Hermes run failed: HTTP 429 … no Claude subscription login found',
  'HTTP 429 Too Many Requests: no login found',
  '429 {"type":"rate_limit_error","message":"No API key provided"}',
  '429: Not logged in · Please run /login',
  'HTTP 429: you are not signed in',
  '429 Invalid API key',
  'HTTP 429: invalid x-api-key',
  '429 invalid authentication credentials',
  'HTTP 429: OAuth token has expired, sign in again',
  'status 429, invalid token',
  '429 authentication_failed',
  'HTTP 429: authentication required, try again later',
  '429 Unauthorized',
];

const QUOTA = [
  '429 Too Many Requests',
  'HTTP 429',
  'rate limit exceeded',
  '429 {"type":"rate_limit_error","message":"This request would exceed your account\'s rate limit"}',
  'Claude usage limit reached, try again later',
  'quota exceeded for this org',
  "You've hit your session limit · resets 6:40pm — 429",
  '429 Too Many Requests, sign in for higher limits',
  '429 Too Many Requests, please log in to get higher limits',
  // Both named: the quota is what holds the turn.
  'You are not signed in: free usage limit reached (429)',
  'Rate limit exceeded: 429 for this API key',
];

test('a failed sign-in is not a rate limit, whatever field carries it', () => {
  for (const msg of AUTH_429) {
    assert.equal(isRateLimitText(msg), false, msg);
    assert.equal(failed({ error: msg }), null, `error: ${msg}`);
    assert.equal(failed({ errors: ['tool failed', msg] }), null, `errors: ${msg}`);
    assert.equal(failed({ api_error_status: 429, error: msg }), null, `status and error: ${msg}`);
    // The claude CLI puts its error in `result`.
    assert.equal(failed({ api_error_status: 429, result: msg }), null, `status and result: ${msg}`);
    assert.equal(bestRateLimit([{ type: 'result', payload: { is_error: true, error: msg } }]), null, `autopsy: ${msg}`);
  }
});

test('the number and the reason may sit in two entries', () => {
  assert.equal(failed({ errors: ['HTTP 429', 'no Claude subscription login found'] }), null);
  assert.equal(failed({ error: 'HTTP 429', result: 'Not logged in' }), null);
});

test('a real quota is still one, by text and by status', () => {
  for (const msg of QUOTA) {
    assert.ok(isRateLimitText(msg), msg);
    assert.equal(failed({ error: msg })?.kind, 'rate_limit', `error: ${msg}`);
    assert.equal(failed({ errors: [msg] })?.kind, 'rate_limit', `errors: ${msg}`);
    assert.equal(failed({ api_error_status: 429, result: msg })?.kind, 'rate_limit', `status: ${msg}`);
  }
  assert.equal(failed({ api_error_status: 429 })?.source, 'status', 'a bare 429 says nothing of a sign-in');
  assert.equal(failed({ errors: ['Not logged in', 'usage limit reached'] })?.kind, 'rate_limit');
});

test('the other signals do not move: the dedicated event, an account with no credit', () => {
  assert.equal(rateLimitFromEvent('rate_limit_event', { rate_limit_info: { status: 'rejected' } })?.source, 'event');
  assert.equal(failed({ api_error_status: 402, error: 'Invalid API key' })?.kind, 'exhausted');
  assert.equal(failed({ errors: ['Not logged in', 'payment required'] })?.kind, 'exhausted');
});

test('no longer a quota, it is not replayed as a transient failure either', () => {
  const classify = (error: string, providerRetries = 0) => classifyTurnFailure({
    error, providerRetries, rateLimited: false, authFailed: false, interrupted: false,
  });
  assert.equal(classify('HTTP 429: no Claude subscription login found, try again later'), 'fatal');
  assert.equal(classify('HTTP 429 … no Claude subscription login found', 3), 'fatal');
  assert.equal(classify('stream disconnected'), 'transient');
});
