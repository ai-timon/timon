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
  'AGENTS_CHANGED_EVENT', 'ALL_FILTER', 'ActiveAgentAvatar', 'AgentAvatar', 'AgentConversation', 'AgentFiles', 'AgentMenuActions',
  'AgentMenuSlot', 'AgentPointerMenu', 'AttachmentsField', 'Badge', 'CHAT_ISLAND_TYPE', 'CONFLICT_DIALOG_SLOT', 'ChatLink', 'ClampedText',
  'ConnectorCards', 'CrewStack', 'DEFAULT_KANBAN_FILTERS', 'DialogPanel', 'Dropdown', 'DropdownMenuRadioGroup', 'DropdownMenuRadioItem',
  'DuplicateAgentDialog', 'EndedMainAgentWelcome', 'FaceAgent', 'FileContextMenu', 'FramedFace', 'GITHUB_STEP_KINDS', 'HOST_ROUTE',
  'HumanStepForm', 'HumanStepSection', 'INSPECTOR_FIELD', 'ISLAND_ICON_TERMINAL', 'InspectorSelect', 'JOB_DIALOG_SLOT',
  'JobDialogContext', 'KANBAN_CARD_SLOT', 'KanbanCardProvider', 'LANDING_CHOICES', 'LANDING_FILTER_KEYS', 'Link', 'LogoField',
  'MENU_DIMMED', 'MainAgentWelcome', 'MarkMergedSection', 'ModelPickerPopover', 'PIPELINE_EDITOR_SLOT', 'PROGRESS_CLASS',
  'PROJECT_SETTINGS_SLOT', 'PUBLISH_DIALOG_SLOT', 'PULL_REQUEST_DIALOG_SLOT', 'PipelineEditorProvider', 'PluginBoundary',
  'ProductTaskForm', 'PublishDialogContext', 'PullRequestDialogContext', 'REPOSITORY_KIND', 'RenameAgentDialog', 'RoleBadge',
  'STEP_KIND_BEHAVIOURS', 'STEP_REPOSITORY', 'Sheet', 'SheetContent', 'SheetTitle', 'SlotRegion', 'SlotSingle', 'StackProjectPicker',
  'StatusLabel', 'TASK_FORM_SLOT', 'TERMINAL_SHOWN_EVENT', 'TODO_BADGE_SLOT', 'TODO_FORM_SLOT', 'TODO_LANDING_SLOT', 'TODO_PROGRESSES',
  'TODO_SURFACE_LIMIT', 'TODO_URGENCIES', 'Tabs', 'TabsContent', 'TabsList', 'TabsTrigger', 'TaskFormModal', 'Textarea', 'TodoBadgeSlot',
  'TodoDetailSlot', 'TodoFormModal', 'TodoItemProvider', 'TonePill', 'URGENCY_CLASS', 'URGENCY_FILTER_KEYS', 'UiDocumentNote',
  'WIDGET_SELECT', 'WidgetButton', 'accentVars', 'actingUser', 'activateIslandTab', 'agentFace', 'agentIdentity', 'agentLabel',
  'agentOptions', 'annotationElementLabel', 'annotationPageLabel', 'announceBrowserAnnotationsPosted', 'apiErrorMessage',
  'apiErrorMessageOrNull', 'approvalPill', 'autoColor', 'backendShortName', 'blocCrew', 'blockedForLine', 'boardTaskQuery',
  'canEditTaskModel', 'canMarkMerged', 'chatHref', 'chatMissionHref', 'checkoutBranch', 'connectorCategories', 'copyToClipboard',
  'countByUrgency', 'createProjectStatusStore', 'crewFaces', 'currentAccount', 'cwdValue', 'daemonMessageText', 'detectTerminalPlatform',
  'dispatchWaitLine', 'effectiveProgress', 'faceFrame', 'fetchTerminalStatus', 'filterBoardTasks', 'filterByLanding', 'filterByUrgency',
  'filterTodoItems', 'findAgent', 'findProject', 'foldText', 'forgeMarkdownHtml', 'formatRunningFor', 'formatScheduled', 'gitRepoId',
  'handOffIdea', 'hasKey', 'humanAge', 'installPackageStyles', 'interruptionLabel', 'invalidateGit', 'isDaemonRunKind', 'isFiltered',
  'isGithubStepKind', 'isGlobalAgent', 'isIconUrl', 'isPluginProofId', 'isPluginStepKind', 'islandTabOf', 'landingChoice', 'landingOf',
  'landingView', 'listHumanSteps', 'listKanbanPipelines', 'loadLayout', 'machineLocalStorage', 'machineScopedStorage',
  'mainAgentChatMode', 'mainAgentOf', 'mdToSafeHtml', 'newIslandId', 'newestBrowserAnnotation', 'numberFormat', 'onAccountChange',
  'onConnectorsChanged', 'onTerminalOpen', 'openAgentEditor', 'openChat', 'openIslandTab', 'openTerminalWindow', 'openTextFile',
  'parseDeps', 'pastedFiles', 'pendingPermissionLine', 'planPipelineOptions', 'postProjectAction', 'priorityTone',
  'projectDefaultRefusalText', 'projectOptions', 'pseudoIdentity', 'readAnnotationAttachment', 'readKanbanFilters', 'refreshGit',
  'refreshGoogleAccountNames', 'refusalText', 'registerCockpitCard', 'registerDefaultOccupant', 'registerProductPage',
  'registerProposalKind', 'replaceBrowserRecording', 'repositoryOfKind', 'requestNavigation', 'resolveHierarchy', 'resolveRole',
  'responseErrorMessage', 'responseErrorText', 'runByTitle', 'saveLayout', 'saveTaskModel', 'savedLanding', 'scopeFromKey', 'scopeKey',
  'scopedToPackage', 'setGitRemote', 'setIslandTabParams', 'settingsPath', 'sharedGet', 'shortModelName', 'showLandingFilter', 'sseOn',
  'statusTotal', 'subscribeMissionsPermissionChanges', 'taskModelMark', 'taskModelPick', 'taskRunAgent', 'taskRunView', 'toast',
  'toggleUrgency', 'unblocksCount', 'updateBrowserAnnotationState', 'useAccess', 'useActiveAgents', 'useAgentIdentities',
  'useAgentLabels', 'useAgents', 'useAttachmentItems', 'useCan', 'useCapabilities', 'useChatMcp', 'useChatProject', 'useChatRail',
  'useChatSkills', 'useColorScheme', 'useEndedWelcome', 'useGit', 'useInIsland', 'useIslandBus', 'useMe', 'usePageAddress', 'usePathname',
  'useProjectMeta', 'useProjects', 'useRouter', 'useSearchParams', 'useSeededIslands', 'useSettingsNavigation', 'useSlotEntries',
  'useStackProject', 'useStoredLayout', 'useZoneVisible', 'visibleUrgencyKeys', 'waitingOnCount', 'whileModuleOption', 'whilePageAllowed',
  'whileZoneVisible', 'widgetButtonClass', 'widgetPicto', 'widgetSegmentClass', 'withProject', 'withTaskModel', 'workflowReturnOf',
  'writeKanbanFilters',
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
