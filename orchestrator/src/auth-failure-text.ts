/**
 * An error message that says nobody is signed in, or that the credentials were
 * refused. Some gateways answer it with HTTP 429 ("HTTP 429 … no Claude
 * subscription login found", issue #598): the number then reads as a quota that
 * reopens by itself, while only a new sign-in helps.
 *
 * Pure leaf: `rate-limit.ts` and `turn-retry.ts` read the same answer.
 */

/** Statements of a failed sign-in. Words that merely mention one ("sign in for
 *  higher limits") are left out: a real quota message carries them. */
const AUTH_FAILURE_TEXT = new RegExp([
  String.raw`\bno\s+(?:[\w-]+\s+){0,4}(?:log-?in|sign-?in|credentials?|(?:x-)?api[\s_-]?key|(?:access|auth|oauth|bearer)[\s_-]?token)\s+(?:was\s+|were\s+)?(?:found|available|configured|provided)\b`,
  String.raw`\bnot\s+(?:currently\s+)?(?:logged|signed)[\s-]in\b`,
  String.raw`\b(?:log|sign)\s+in\s+again\b`,
  String.raw`\b(?:please|must|need\s+to)\s+(?:run\s+\W?/login\b|(?:log|sign)\s+in\b(?!\s+(?:for|to\s+(?:get|increase|raise|unlock))\b))`,
  String.raw`\b(?:log-?in|sign-?in|authentication)\s+(?:is\s+)?required\b`,
  String.raw`\b(?:log-?in|sign-?in|credentials?|(?:x-)?api[\s_-]?key|(?:access|auth|oauth|bearer|refresh)[\s_-]?token|token)\s+(?:has\s+|have\s+|is\s+|are\s+|was\s+)?(?:been\s+)?(?:expired|invalid|revoked|missing)\b`,
  String.raw`\b(?:invalid|expired|revoked|incorrect|missing)[\s_-]+(?:[\w-]+\s+){0,2}(?:log-?in|credentials?|(?:x-)?api[\s_-]?key|token)\b`,
  String.raw`\bauthentication[\s_]+(?:has\s+)?(?:failed|error)\b`,
  String.raw`\b(?:failed\s+to|could\s+not|cannot)\s+authenticate\b`,
  String.raw`\bunauthori[sz]ed\b`,
].join('|'), 'i');

/** A quota the message names itself, beyond the status and its reason phrase
 *  ("429 Too Many Requests"). `rate_limit_error` is the type some APIs give
 *  every 429, whatever its cause. */
const QUOTA_NAMED = /\bquota\b|usage.?limit|rate.?limit(?!_error)/i;

/** True when a free-form error message says the sign-in failed. A message that
 *  also names a quota is a quota. */
export function isAuthFailureText(msg: unknown): boolean {
  return typeof msg === 'string' && AUTH_FAILURE_TEXT.test(msg) && !QUOTA_NAMED.test(msg);
}
