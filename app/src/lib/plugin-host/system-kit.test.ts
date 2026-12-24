/** `@timon/system`: the names it opens, and how a package's styles stay in their place. */
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PLATFORM_MODULES } from './modules';
import { platformModuleExports } from './platform-modules';
import * as system from './system-kit';

const NAMES = [
  'annotationElementLabel', 'annotationPageLabel', 'announceBrowserAnnotationsPosted', 'createProjectStatusStore', 'installPackageStyles',
  'newestBrowserAnnotation', 'openChat', 'postProjectAction', 'readAnnotationAttachment', 'replaceBrowserRecording', 'scopedToPackage', 'sseOn',
  'toast', 'updateBrowserAnnotationState', 'useAgentLabels', 'useChatProject', 'whileZoneVisible',
];

test('the module serves exactly the names of the kit, and no other', () => {
  assert.deepEqual(Object.keys(system).filter((name) => name !== 'default').sort(), NAMES);
  assert.deepEqual(platformModuleExports('system.js'), NAMES);
  assert.equal(PLATFORM_MODULES['@timon/system'], '/api/ui/plugin-modules/system.js');
});

test('a package is painted inside its scope, in a wrapper without a box, its props untouched', () => {
  const Scoped = system.scopedToPackage('acme', ({ name }: { name: string }) => React.createElement('b', null, name));
  assert.equal(renderToStaticMarkup(React.createElement(Scoped, { name: 'x' })), '<div data-timon-plugin="acme" style="display:contents"><b>x</b></div>');
});

test('its styles come before the app\'s, and leave with it', async (t) => {
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<head><link rel="stylesheet" href="app.css"></head>');
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: dom.window.document });
  t.after(() => { if (before) Object.defineProperty(globalThis, 'document', before); else Reflect.deleteProperty(globalThis, 'document'); });
  const dispose = system.installPackageStyles('acme', '.a{}');
  assert.equal(dom.window.document.head.firstElementChild?.textContent, '.a{}');
  dispose();
  assert.equal(dom.window.document.head.querySelector('style'), null);
});
