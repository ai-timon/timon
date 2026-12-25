/**
 * The platform modules a plugin bundle may import (`react`, `@timon/ui`, …).
 *
 * They live here rather than inside the route that serves them so that the
 * surface can be READ by a test: `@timon/ui` is part of the SDK contract
 * (§10.15), and an export removed from it breaks every installed plugin that
 * imports it. The route is a thin transport over this table.
 *
 * Each source is an ES module that re-exports from the single React and the
 * single component tree the app owns — a plugin never bundles its own.
 */
/** The runtime names of `system-kit.ts`, held to it by `system-kit.test.ts`. */
const SYSTEM_NAMES = [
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
] as const;

export const PLATFORM_MODULE_SOURCES: Record<string, string> = {
  // `react`: the app's React 19. The names after `useSyncExternalStore` open
  // client API 20 — a host 19 does not export them, so a plugin importing one
  // declares 20. `react/jsx-runtime` is deliberately not served.
  'react.js': 'const r=globalThis.__TIMON_PLATFORM__.react;export default r;export const createElement=r.createElement,cloneElement=r.cloneElement,createContext=r.createContext,Fragment=r.Fragment,Component=r.Component,PureComponent=r.PureComponent,memo=r.memo,lazy=r.lazy,Suspense=r.Suspense,useCallback=r.useCallback,useContext=r.useContext,useEffect=r.useEffect,useId=r.useId,useLayoutEffect=r.useLayoutEffect,useMemo=r.useMemo,useReducer=r.useReducer,useRef=r.useRef,useState=r.useState,useSyncExternalStore=r.useSyncExternalStore,'
    + 'use=r.use,useActionState=r.useActionState,useOptimistic=r.useOptimistic,useTransition=r.useTransition,useDeferredValue=r.useDeferredValue,startTransition=r.startTransition,'
    + 'forwardRef=r.forwardRef,useImperativeHandle=r.useImperativeHandle,Children=r.Children,isValidElement=r.isValidElement;',
  'react-dom.js': 'const r=globalThis.__TIMON_PLATFORM__.reactDom;export default r;export const createPortal=r.createPortal,flushSync=r.flushSync;',
  // `@timon/ui`: the two composition slots, then the component kit
  // (`ui-kit.ts`). A name removed from here breaks every plugin that imports
  // it — the surface snapshot (§10.15) refuses it.
  'ui.js': 'const p=globalThis.__TIMON_PLATFORM__,u=p.ui;'
    + 'export const Slot=p.Slot,SlotKeyed=p.SlotKeyed,'
    + 'Tile=u.Tile,BrandMark=u.BrandMark,Button=u.Button,Input=u.Input,Label=u.Label,Separator=u.Separator,Switch=u.Switch,'
    + 'DropdownMenu=u.DropdownMenu,DropdownMenuTrigger=u.DropdownMenuTrigger,DropdownMenuContent=u.DropdownMenuContent,'
    + 'DropdownMenuItem=u.DropdownMenuItem,DropdownMenuCheckboxItem=u.DropdownMenuCheckboxItem,'
    + 'DropdownMenuLabel=u.DropdownMenuLabel,DropdownMenuSeparator=u.DropdownMenuSeparator,'
    + 'Tooltip=u.Tooltip,TooltipTrigger=u.TooltipTrigger,TooltipContent=u.TooltipContent,TooltipProvider=u.TooltipProvider,'
    + 'AnchoredPopover=u.AnchoredPopover,'
    + 'Dialog=u.Dialog,DialogPortal=u.DialogPortal,DialogOverlay=u.DialogOverlay,DialogTrigger=u.DialogTrigger,DialogClose=u.DialogClose,DialogContent=u.DialogContent,DialogHeader=u.DialogHeader,DialogFooter=u.DialogFooter,DialogTitle=u.DialogTitle,DialogDescription=u.DialogDescription,Select=u.Select,SelectGroup=u.SelectGroup,SelectValue=u.SelectValue,SelectTrigger=u.SelectTrigger,SelectContent=u.SelectContent,SelectLabel=u.SelectLabel,SelectItem=u.SelectItem,SelectSeparator=u.SelectSeparator,SelectScrollUpButton=u.SelectScrollUpButton,SelectScrollDownButton=u.SelectScrollDownButton,HUD_SURFACE=u.HUD_SURFACE,'
    + 'cn=u.cn,t=u.t,getLocale=u.getLocale,createTranslator=u.createTranslator,useTodoItem=u.useTodoItem,useTodoDetail=u.useTodoDetail,useMissionItem=u.useMissionItem,useAgentMenuItem=u.useAgentMenuItem,useConnectionForm=u.useConnectionForm,'
    + 'useIslandContent=u.useIslandContent,startIslandDrag=u.startIslandDrag,openInIsland=u.openInIsland,'
    + 'useUiDocument=u.useUiDocument,UiDocumentFrame=u.UiDocumentFrame,uiDocumentUrl=u.uiDocumentUrl,'
    + 'useSecretRequest=u.useSecretRequest,useFenceGrant=u.useFenceGrant,useUpdateStatus=u.useUpdateStatus,'
    + 'usePromptHistory=u.usePromptHistory,canRecallPrompt=u.canRecallPrompt,isTextareaWrapped=u.isTextareaWrapped,'
    + 'useChatMessage=u.useChatMessage,useChatMission=u.useChatMission,useComposerReply=u.useComposerReply,MessageActionButton=u.MessageActionButton,'
    + 'useBrowserChrome=u.useBrowserChrome,useBrowserRecording=u.useBrowserRecording,useBrowserSurface=u.useBrowserSurface,useBrowserAnnotations=u.useBrowserAnnotations,'
    + 'useModelPicker=u.useModelPicker,useBackendCatalog=u.useBackendCatalog,vendorLabel=u.vendorLabel,isPickable=u.isPickable,accountStateHint=u.accountStateHint,'
    + 'byPower=u.byPower,matchesQuery=u.matchesQuery,formatWindow=u.formatWindow,useModelFavorites=u.useModelFavorites,'
    + 'isNewModel=u.isNewModel,backendLimits=u.backendLimits,BackendLimitsBadge=u.BackendLimitsBadge,AccountStateBadge=u.AccountStateBadge,'
    + 'useProviderCliCards=u.useProviderCliCards,NativeViewCover=u.NativeViewCover,useTaskForm=u.useTaskForm,useOpenInNewWindow=u.useOpenInNewWindow,NavLink=u.NavLink,useDirectoryBrowser=u.useDirectoryBrowser,confirmAction=u.confirmAction,useConfirmDialog=u.useConfirmDialog,useGlassScope=u.useGlassScope,'
    + 'formatDate=u.formatDate,formatTime=u.formatTime,formatDateTime=u.formatDateTime,formatNumber=u.formatNumber,formatPercent=u.formatPercent,formatBytes=u.formatBytes,formatRelativeTime=u.formatRelativeTime,formatAgeShort=u.formatAgeShort,formatList=u.formatList,compareText=u.compareText,useAppCard=u.useAppCard,useMcpTab=u.useMcpTab,apiErrorMessage=u.apiErrorMessage,parseApiError=u.parseApiError,'
    + 'BoardCard=u.BoardCard,DetailShell=u.DetailShell,DetailFrame=u.DetailFrame,useKanbanCard=u.useKanbanCard,useTodoForm=u.useTodoForm,useJobDialog=u.useJobDialog,usePublishDialog=u.usePublishDialog,useGitStackProject=u.useGitStackProject,GitStackProjectPicker=u.GitStackProjectPicker,useTodoOpener=u.useTodoOpener,useProjectSettings=u.useProjectSettings,useProjectSignal=u.useProjectSignal,ProjectSignalLine=u.ProjectSignalLine,ProjectSignalAction=u.ProjectSignalAction,useWidgetCount=u.useWidgetCount,useWidgetAttention=u.useWidgetAttention,useWidgetMenu=u.useWidgetMenu,useWidgetInFront=u.useWidgetInFront,usePageToc=u.usePageToc,useAgentMascot=u.useAgentMascot,useEmailCode=u.useEmailCode,useLookStyler=u.useLookStyler,useAgentFolders=u.useAgentFolders,usePullRequestDialog=u.usePullRequestDialog,usePipelineEditor=u.usePipelineEditor,'
    + 'useProviderPage=u.useProviderPage,ProviderSection=u.ProviderSection,ProviderSettingRow=u.ProviderSettingRow,useProviderRow=u.useProviderRow,ProviderRow=u.ProviderRow,'
    + 'useNotices=u.useNotices,useNotice=u.useNotice,useUpdateDialog=u.useUpdateDialog,onAccountChange=u.onAccountChange,'
    + 'useAgentsView=u.useAgentsView,useAgentsCanvasStyle=u.useAgentsCanvasStyle,useAgentsActionMenu=u.useAgentsActionMenu,useAgentNodeCard=u.useAgentNodeCard,MenuActionItem=u.MenuActionItem,useAgentsWorkspaceSelector=u.useAgentsWorkspaceSelector,useAgentsWorkspaceMenu=u.useAgentsWorkspaceMenu,'
    + 'useStandaloneApp=u.useStandaloneApp,'
    + 'useMarketplaceCard=u.useMarketplaceCard,useMarketplacePage=u.useMarketplacePage,'
    + 'usePluginTile=u.usePluginTile,usePluginRow=u.usePluginRow,usePluginInstallButton=u.usePluginInstallButton,usePluginEmptyState=u.usePluginEmptyState,usePluginBento=u.usePluginBento,usePluginCover=u.usePluginCover,usePluginTypes=u.usePluginTypes,usePluginPro=u.usePluginPro,'
    + 'useItemTile=u.useItemTile,useItemRow=u.useItemRow,useItemPage=u.useItemPage,'
    + 'useSkillRecipients=u.useSkillRecipients,useSkillHolders=u.useSkillHolders,'
    + 'useConnectorAccess=u.useConnectorAccess;',
  'api.js': 'export const api=globalThis.__TIMON_PLATFORM__.api;',
  'theme.js': 'export const theme=globalThis.__TIMON_PLATFORM__.theme;',
  'navigate.js': 'export const navigate=globalThis.__TIMON_PLATFORM__.navigate;',
  // `@timon/system` (`system-kit.ts`): not part of the contract, so never in its snapshot.
  'system.js': `const s=globalThis.__TIMON_PLATFORM__.system;export const ${SYSTEM_NAMES.map((name) => `${name}=s.${name}`).join(',')};`,
};

/** Names a module exports, read from its source — the snapshot test compares
 *  this to `contract-surface.json`, so an export cannot vanish silently. */
export function platformModuleExports(module: string): string[] {
  const source = PLATFORM_MODULE_SOURCES[module];
  if (!source) return [];
  const names = new Set<string>();
  for (const match of source.matchAll(/export const ([\w$]+)=/g)) names.add(match[1]!);
  // `export const a=…,b=…` : the names after the first are not preceded by
  // `export const`, so read the whole declaration list.
  for (const declaration of source.matchAll(/export const ((?:[\w$]+=[^;]+))/g)) {
    for (const part of declaration[1]!.split(',')) {
      const name = part.split('=')[0]!.trim();
      if (/^[\w$]+$/.test(name)) names.add(name);
    }
  }
  if (/export default /.test(source)) names.add('default');
  return [...names].sort();
}
