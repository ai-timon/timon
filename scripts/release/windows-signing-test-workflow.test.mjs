/** Static checks on .github/workflows/windows-signing-test.yml, which can sign as Timon. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readWorkflow } from './workflow-text.mjs';

const wf = readWorkflow('windows-signing-test.yml');

test('the signing test is started by hand, from main only', () => {
  assert.deepEqual(wf.triggers().names, ['workflow_dispatch']);
  assert.equal(wf.keyOf('sign', 'if'), "github.repository == 'ai-timon/timon' && github.ref == 'refs/heads/main'");
  assert.equal(wf.keyOf('sign', 'environment'), 'release-build');
});

test('it installs nothing, reads no secret and keeps nothing', () => {
  assert.doesNotMatch(wf.code, /\bnpm\b|\bnpx\b|secrets\.|upload-artifact|contents:\s*write/);
  for (const [, ref] of wf.code.matchAll(/uses: [^@\s]+@(\S+)/g)) assert.match(ref, /^[0-9a-f]{40}$/);
});
