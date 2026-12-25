/** `@timon/system`: the names it opens, and how a package's styles stay in their place. */
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PLATFORM_MODULES } from './modules';
import { platformModuleExports } from './platform-modules';
import * as system from './system-kit';

const NAMES = [
  'AGENTS_CHANGED_EVENT', 'AGENTS_STRUCTURE_CHANGED_EVENT', 'ATTENTION_TEXT', 'AccountLinkDialog', 'ActiveAgentAvatar', 'AgentAvatar',
  'AgentConversation', 'AgentFiles', 'AgentMenuActions', 'AgentMenuSlot', 'AgentPointerMenu', 'BROKEN_TEXT', 'BROWSER_DRAWER_SLOT',
  'BROWSER_PANEL_NAVIGATE', 'BackToLocalButton', 'Badge', 'BrowserChromeProvider', 'BrowserDrawerSlot', 'BrowserProfileSelect', 'BrowserSurfaceSlot',
  'BrowserToolbarSlot', 'CHAT_ISLAND_TYPE', 'ChatLink', 'ChipToggles', 'ConnectorCards', 'ConversationView', 'CopyNotificationButton',
  'DEFAULT_EXCLUDED_APPS', 'DropdownMenuGroup', 'DuplicateAgentDialog', 'EMPTY_PROJECTS_ACTIVITY', 'EndedMainAgentWelcome', 'ExcludedAppsDialog',
  'FaceAgent', 'FileContextMenu', 'FramedFace', 'GestureLink', 'HOST_ROUTE', 'HOST_SOURCE', 'ISLAND_ICON_BROWSER', 'ISLAND_ICON_TERMINAL',
  'LOCAL_MACHINE_ID', 'Link', 'LogoField', 'MACHINE_NAME_MAX', 'MACHINE_URL_MAX', 'MENU_DIMMED', 'MENU_FOLLOWS', 'MainAgentWelcome',
  'MissionSpansTimeline', 'ModelPickerPopover', 'NotificationIconBadge', 'NotificationKindBadge', 'PLUGIN_DRAWER_PREFIX', 'PRIVACY_DOCS_URL',
  'PRODUCT_NAME', 'PluginPermissionDialog', 'PluginPermissionNotificationAction', 'PoleDialog', 'ProjectDisc', 'ProjectEditDialog',
  'ProjectSignalReporters', 'ProjectSignalSlot', 'RenameAgentDialog', 'RunStatusBadge', 'STATE_VISUALS', 'SegControl', 'SegmentedChoice', 'Sheet',
  'SheetContent', 'SheetHeader', 'SheetTitle', 'SlotRegion', 'TERMINAL_SHOWN_EVENT', 'Textarea', 'Tip', 'TonePill', 'TraceTimeline', 'UiDocumentNote',
  'UrgentPill', 'VIEW_SEARCH_KEYSHORTCUTS', 'WIDGET_SELECT', 'WidgetButton', 'WorkspaceMenuSlot', 'accentVars', 'activateIslandTab',
  'activeMachineId', 'agentFace', 'agentIdentity', 'agentLabel', 'agentsInMission', 'annotationElementLabel', 'annotationPageLabel',
  'announceBrowserAnnotationsPosted', 'apiErrorMessage', 'apiErrorMessageOrNull', 'apiLevelVerdict', 'autoColor', 'cachedUiZoom', 'cardPrimary',
  'chatHref', 'chatMissionHref', 'checkoutBranch', 'cleanMachineName', 'commandsProblem', 'computerAppMode', 'connectorCategories', 'copyToClipboard',
  'createProjectStatusStore', 'cwdValue', 'dateTimeFormat', 'defaultLookFor', 'deleteWorkspaceAfterConfirm', 'desktopBridge',
  'detectTerminalPlatform', 'dropConfirmText', 'dropDoneText', 'faceFrame', 'fetchTelemetryPreference', 'fetchTerminalStatus', 'findAgent',
  'findProject', 'fleetErrorKind', 'foldText', 'formatDuration', 'formatTokens', 'gitRepoId', 'humanAge', 'installPackageStyles', 'invalidateGit',
  'isAsleep', 'isExternalHref', 'isGlobalAgent', 'isHttpUrl', 'isIconUrl', 'isModuleExplicitlyOn', 'isModuleOn', 'isValidAgentName', 'islandTabOf',
  'lastSeenLabel', 'listMachines', 'loadLayout', 'machineLocalStorage', 'machineScopedStorage', 'machineSessionStorage', 'mainAgentChatMode',
  'mainAgentOf', 'mdToSafeHtml', 'nativeBrowserRequest', 'newIslandId', 'newestBrowserAnnotation', 'normalizeAgentName', 'normalizeAllowedApps',
  'normalizeExcludedApps', 'normalizeMachineUrl', 'notificationHref', 'onAccountAnnounced', 'onAddRequest', 'onConnectorsChanged', 'onTerminalOpen',
  'openAgentEditor', 'openChat', 'openIslandTab', 'openTerminalWindow', 'openTextFile', 'pairMachine', 'parseJsonList', 'pendingFor', 'pickLabel',
  'pickableServers', 'pipelineOptionName', 'pipelineRefusal', 'plainPreview', 'planPipelineOptions', 'postProjectAction', 'probeMachine',
  'projectLastActivity', 'putTelemetryPreference', 'readAnnotationAttachment', 'readProject', 'readUiZoom', 'refreshGit', 'refreshGoogleAccountNames',
  'registerAgentsView', 'registerCockpitCard', 'registerDefaultOccupant', 'registerProductPage', 'reltime', 'remoteAccountLabel', 'removeMachine',
  'renameMachine', 'renderSlotEntries', 'replaceBrowserRecording', 'reportNoUnread', 'reportUsage', 'requestAddMachine', 'resolveHierarchy',
  'resolveRole', 'responseErrorMessage', 'responseErrorText', 'safeJson', 'saveLayout', 'scopeFromKey', 'scopeKey', 'scopedToPackage', 'setGitRemote',
  'setIslandTabParams', 'setProjectPole', 'settingsPath', 'sharedGet', 'showsMascot', 'slotEntry', 'sseOn', 'subscribeUiZoom', 'switchToLocal',
  'switchToMachine', 'systemNotificationText', 'takeAddRequest', 'takePendingBrowserUrl', 'taskModelPick', 'telemetryStatusText', 'thinkingBarFor',
  'thinkingValues', 'toast', 'updateBrowserAnnotationState', 'usageSurface', 'useAccess', 'useActiveAgents', 'useAgentIdentities', 'useAgentLabels',
  'useAgents', 'useAgentsContentClass', 'useBuiltInBrowser', 'useCan', 'useCapabilities', 'useChatConversation', 'useChatMcp', 'useChatProject',
  'useChatRail', 'useChatSkills', 'useColorScheme', 'useEndedWelcome', 'useGit', 'useHoldNavExpanded', 'useInIsland', 'useIslandBus',
  'useIslandGesture', 'useIslandUnderPopup', 'useNativeViewsCovered', 'useNavChrome', 'usePageAddress', 'usePathname', 'usePendingCommandRequests',
  'useProjects', 'useProjectsActivity', 'useProviderAccess', 'useReportedProblems', 'useReportedProblemsOf', 'useRouter', 'useSearchParams',
  'useSeededIslands', 'useSettingsNavigation', 'useSlotEntries', 'useSlotEntry', 'useStoredLayout', 'useViewSearchShortcut', 'useWorkspaceLayout',
  'useZoneVisible', 'whileModuleOff', 'whileModuleOption', 'whilePageAllowed', 'whileZoneVisible', 'widgetButtonClass', 'workspaceRowHandover',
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
