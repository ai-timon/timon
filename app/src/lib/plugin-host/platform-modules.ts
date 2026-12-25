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
