/** `@timon/system`: the names it opens, and how a package's styles stay in their place. */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PLATFORM_MODULES } from './modules';
import { platformModuleExports } from './platform-modules';
import * as system from './system-kit';

const NAMES = [
  'AGENTS_CHANGED_EVENT', 'ActiveAgentAvatar', 'AgentAvatar', 'AgentConversation', 'AgentFiles', 'AgentMenuActions', 'AgentMenuSlot',
  'AgentPointerMenu', 'Badge', 'CHAT_ISLAND_TYPE', 'ChatLink', 'ConnectorCards', 'DuplicateAgentDialog', 'EndedMainAgentWelcome', 'FaceAgent',
  'FileContextMenu', 'FramedFace', 'HOST_ROUTE', 'ISLAND_ICON_TERMINAL', 'Link', 'LogoField', 'MENU_DIMMED', 'MainAgentWelcome', 'RenameAgentDialog',
  'Sheet', 'SheetContent', 'SheetTitle', 'SlotRegion', 'TERMINAL_SHOWN_EVENT', 'Textarea', 'UiDocumentNote', 'accentVars', 'activateIslandTab',
  'agentFace', 'agentIdentity', 'agentLabel', 'annotationElementLabel', 'annotationPageLabel', 'announceBrowserAnnotationsPosted', 'apiErrorMessage',
  'autoColor', 'chatHref', 'connectorCategories', 'copyToClipboard', 'createProjectStatusStore', 'cwdValue', 'detectTerminalPlatform', 'faceFrame',
  'fetchTerminalStatus', 'findAgent', 'findProject', 'foldText', 'humanAge', 'installPackageStyles', 'isGlobalAgent', 'isIconUrl', 'islandTabOf',
  'loadLayout', 'machineLocalStorage', 'machineScopedStorage', 'mainAgentChatMode', 'mainAgentOf', 'mdToSafeHtml', 'newIslandId',
  'newestBrowserAnnotation', 'onConnectorsChanged', 'onTerminalOpen', 'openAgentEditor', 'openChat', 'openIslandTab', 'openTerminalWindow',
  'postProjectAction', 'readAnnotationAttachment', 'registerCockpitCard', 'registerDefaultOccupant', 'registerProductPage', 'replaceBrowserRecording',
  'resolveHierarchy', 'responseErrorMessage', 'saveLayout', 'scopeFromKey', 'scopeKey', 'scopedToPackage', 'setIslandTabParams', 'settingsPath',
  'sharedGet', 'sseOn', 'toast', 'updateBrowserAnnotationState', 'useActiveAgents', 'useAgentLabels', 'useAgents', 'useCan', 'useCapabilities',
  'useChatMcp', 'useChatProject', 'useChatSkills', 'useColorScheme', 'useEndedWelcome', 'useInIsland', 'useIslandBus', 'usePathname', 'useProjects',
  'useRouter', 'useSearchParams', 'useSeededIslands', 'useSettingsNavigation', 'useSlotEntries', 'whileModuleOption', 'whilePageAllowed',
  'whileZoneVisible', 'widgetButtonClass',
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

test('what a package paints in the body carries its scope, and an app component outside a package none', async () => {
  const { usePackageScope } = await import('./package-scope');
  const Panel = () => React.createElement('i', usePackageScope());
  assert.equal(renderToStaticMarkup(React.createElement(Panel)), '<i></i>');
  assert.match(renderToStaticMarkup(React.createElement(system.scopedToPackage('acme', Panel))), /<i data-timon-plugin="acme"><\/i>/);
  const { packageStyles } = await import(pathToFileURL(join(process.cwd(), '..', 'scripts', 'build-package.mjs')).href) as { packageStyles: (dir: string, id: string) => Promise<string> };
  const css = await packageStyles(join(process.cwd(), '..', 'plugins', 'dreams'), 'dreams');
  assert.match(css, /^:where\(\[data-timon-plugin="dreams"\],\[data-timon-plugin="dreams"\] \*\)\.flex \{/m);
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

test('a product page keeps its path, its name and its menu entry, behind the checks of a module', async (t) => {
  const { fetchCapabilities, resetCapabilitiesCacheForTests } = await import('@/lib/capabilities');
  const { navLabelOf } = await import('@/lib/nav-labels');
  const { clientContext } = await import('./loader');
  const { declareSlot, resetSlotsForTests, slotEntry, slotEntries } = await import('./slots');
  resetSlotsForTests();
  resetCapabilitiesCacheForTests();
  for (const [name, kind] of [['page', 'keyed'], ['nav.item', 'list'], ['cockpit.widget', 'list']] as const) declareSlot(name, kind);
  const before = globalThis.fetch;
  t.after(() => { globalThis.fetch = before; resetSlotsForTests(); resetCapabilitiesCacheForTests(); });
  const grant = async (hidden: string[], surfaces: object) => {
    globalThis.fetch = async () => Response.json({ modules: [], ui: { hidden, home: '/' }, surfaces });
    await fetchCapabilities(true);
  };
  const nothing = { pages: [], widgets: [], nav: [], plugins: [], themes: [], layouts: [] };
  const shown = () => ({ page: slotEntry('page', '/brain') !== null, nav: slotEntries('nav.item').map((e) => e.key), card: slotEntries('cockpit.widget').length });
  const Empty = () => null;
  const mount = () => {
    const ctx = clientContext('vault', ['page', 'nav.item', 'cockpit.widget'], undefined, [], false, true);
    system.registerProductPage(ctx, { route: '/brain', Component: Empty, nav: { label: () => 'Brain', icon: Empty as never, order: 20, zone: 'nav.brain' } });
    system.registerCockpitCard(ctx, { key: 'vault-graph', zone: 'cockpit.vault-graph', widget: {}, Component: Empty });
    return ctx;
  };

  await grant([], { all: true });
  const ctx = mount();
  assert.deepEqual(shown(), { page: true, nav: ['/brain'], card: 1 });
  assert.equal(slotEntries('nav.item')[0]?.order, 20);
  assert.equal(navLabelOf('/brain/notes'), 'Brain');
  await grant(['nav.brain'], { all: true });
  assert.deepEqual(shown(), { page: true, nav: [], card: 1 }, 'a hidden entry leaves the page its address');
  await grant([], { ...nothing, widgets: ['vault'], plugins: ['@timon/vault', 'vault'] });
  assert.deepEqual(shown(), { page: true, nav: [], card: 1 }, 'the card brings no menu entry: the page gate refuses that address');
  await grant([], { ...nothing, plugins: ['somebody-else'] });
  assert.deepEqual(shown(), { page: false, nav: [], card: 0 }, 'a role without the package');
  await grant([], { ...nothing, pages: ['/brain'] });
  assert.deepEqual(shown(), { page: true, nav: ['/brain'], card: 0 });
  ctx.dispose();
  assert.deepEqual(shown(), { page: false, nav: [], card: 0 });
  assert.equal(navLabelOf('/brain'), null);

  await grant(['nav.brain', 'cockpit.vault-graph'], { all: true });
  const late = mount();
  assert.deepEqual(shown(), { page: true, nav: [], card: 0 }, 'capabilities already known hide it from the start');
  late.dispose();
});
