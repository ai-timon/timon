/** The question stays on its row under the product's own dialog, and goes to the dialog of a plugin that replaces it. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { mountSettings } from './settings-test-dom';

test('the product\'s dialog does not take the question away from the row; a plugin\'s does', async (t) => {
  const { CONFIRM_DIALOG_SLOT, register } = await import('@/lib/plugin-host/slots');
  const { answerConfirmsForTests } = await import('@/components/confirm-dialog/confirm-dialog-context');
  const { useInlineConfirm } = await import('./use-inline-confirm');
  const answers: boolean[] = [];
  t.after(register({ slot: CONFIRM_DIALOG_SLOT, pluginId: '@timon/settings', fallback: true }, () => null));
  const w = await mountSettings(t, {
    param: null,
    element: (React) => React.createElement(function Row() {
      const { ask, question } = useInlineConfirm();
      return React.createElement('div', null,
        React.createElement('button', { onClick: () => { void ask({ title: 'Delete it?', confirmLabel: 'Delete', destructive: true }).then((yes) => answers.push(yes)); } }, 'Remove'),
        question());
    }),
  });
  await w.click(w.button('Remove'));
  assert.match(w.doc.querySelector('[role="alertdialog"]')?.textContent ?? '', /Delete it\?/);
  await w.click(w.button('Delete'));
  assert.deepEqual(answers, [true]);

  t.after(register({ slot: CONFIRM_DIALOG_SLOT, pluginId: 'acme' }, () => null));
  answerConfirmsForTests(() => false);
  t.after(() => answerConfirmsForTests(null));
  await w.click(w.button('Remove'));
  assert.equal(w.doc.querySelector('[role="alertdialog"]'), null);
  assert.deepEqual(answers, [true, false]);
});
