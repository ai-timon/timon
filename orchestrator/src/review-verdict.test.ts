/**
 * Tests of the review comment parser (review-verdict.ts): the JSON details
 * survive whatever surrounds them, and a verdict is only read from a whole
 * word, since a wrong `pass` opens the merge gate.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReviewJsonDetails, parseReviewVerdict } from './review-verdict.js';

const DETAILS = { findings: ['missing test'], suggested_fixes: 'add the test' };
const JSON_BLOCK = JSON.stringify(DETAILS, null, 2);
const NOTHING = { findings: null, suggested_fixes: null };

test('details: a fenced JSON block is read, with prose around it', () => {
  const comment = `verdict: changes_requested\n\nDetails:\n\`\`\`json\n${JSON_BLOCK}\n\`\`\`\n\nThanks {again}.`;
  assert.deepEqual(parseReviewJsonDetails(comment), DETAILS);
  assert.deepEqual(parseReviewVerdict(comment), { verdict: 'changes_requested', feedback: 'add the test' });
});

test('details: prose after the closing brace is ignored', () => {
  assert.deepEqual(parseReviewJsonDetails(`${JSON_BLOCK}\nThat is all.`), DETAILS);
});

test('details: braces in the prose before the JSON are skipped', () => {
  for (const prose of ['Use {braces} here.', 'The { is never closed.', 'Call f({ a: "}" }).', 'Got {} back.', 'Got {"a": 1} back.', 'Got {"a": 1,} back.']) {
    assert.deepEqual(parseReviewJsonDetails(`${prose}\n${JSON_BLOCK}\nDone.`), DETAILS, prose);
  }
});

test('details: braces, quotes and backslashes inside strings do not end the object', () => {
  const details = { findings: ['a "}" in C:\\dir\\', 'an open {'], suggested_fixes: 'escape \\" and }' };
  assert.deepEqual(parseReviewJsonDetails(`${JSON.stringify(details)} end }`), details);
});

test('details: a truncated JSON is still repaired', () => {
  assert.deepEqual(parseReviewJsonDetails('Uses {braces}.\n{"findings":["a","b'), { findings: ['a', 'b'], suggested_fixes: null });
  assert.deepEqual(
    parseReviewJsonDetails('```json\n{"findings":["a"],"suggested_fixes":"fix the te'),
    { findings: ['a'], suggested_fixes: 'fix the te' },
  );
});

test('details: one finding of a broken report is never taken for the whole report', () => {
  assert.deepEqual(parseReviewJsonDetails('{"findings":[{"suggested_fixes":"x"},{"fi'), NOTHING);
  assert.deepEqual(parseReviewJsonDetails('{"findings":[{"suggested_fixes":"x"},]}'), NOTHING);
});

test('details: nothing usable gives nulls', () => {
  for (const comment of ['', 'No JSON.', 'Only {braces}.', '{"findings":[]}', '{"verdict":"pass"} ok']) {
    const { findings, suggested_fixes } = parseReviewJsonDetails(comment);
    assert.deepEqual({ findings, suggested_fixes }, NOTHING, comment);
  }
});

test('verdict: a longer token is not the word it starts with', () => {
  for (const comment of [
    'verdict: ok_with_changes', 'verdict: approved_with_changes', 'verdict: pass_after_fix', 'verdict: pass-after-fix',
    'verdict: passed', 'verdict: changes_requested_later', '"verdict": "pass_after_fix"',
    '{"verdict": "approved_with_changes"}', '{"verdict": "ok, with changes"}', '{"verdict": "approved with changes"}',
  ]) {
    assert.deepEqual(parseReviewVerdict(comment), { verdict: 'unknown', feedback: null }, comment);
  }
});

test('verdict: the accepted forms still read', () => {
  for (const comment of [
    'verdict: pass', 'verdict: ok.', 'verdict: pass\nLooks good.', 'verdict: pass - looks good', 'Verdict = LGTM',
    '**verdict**: ok.', '**verdict: pass**', '"verdict": "approved"', '{"verdict":"pass","findings":[]}', '{"verdict":"pass',
  ]) {
    assert.equal(parseReviewVerdict(comment).verdict, 'pass', comment);
  }
  for (const comment of [
    'verdict: changes_requested', 'verdict: changes requested.', 'verdict: needs-changes', 'verdict: rejected',
    '{"verdict":"request_changes"}',
  ]) {
    assert.equal(parseReviewVerdict(comment).verdict, 'changes_requested', comment);
  }
});
