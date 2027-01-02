/**
 * The files a compared model changed (`changed-files.tsx`): two of them must
 * never read the same, since a phone has no hover to show the whole path.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChangedFiles } from './changed-files';

const file = (path: string) => ({ path, status: 'modified' as const, added: 1, removed: 1 });

const names = (paths: string[]): string[] => {
  const html = renderToStaticMarkup(createElement(ChangedFiles, {
    count: paths.length, changes: { files: paths.map(file), total: paths.length, truncated: false },
  }));
  return [...html.matchAll(/<li[^>]*><span[^>]*>([^<]*)<\/span>/g)].map((found) => found[1]!);
};

test('files that share a name and a folder name are still told apart', () => {
  const shown = names(['packages/shop/src/index.ts', 'packages/blog/src/index.ts']);
  assert.equal(shown.length, 2);
  assert.notEqual(shown[0], shown[1]);
});

test('a name is only as long as it takes to tell it from the others', () => {
  assert.deepEqual(names(['index.ts', 'shop/index.ts', 'shop/src/app.ts', 'packages/shop/index.ts']), [
    'index.ts', 'shop/index.ts', 'app.ts', 'packages/shop/index.ts',
  ]);
});
