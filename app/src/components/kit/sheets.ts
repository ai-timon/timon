/**
 * The 64 component sheets of the charter, each in the one family that builds
 * it. A family is a folder here, a sheet is a file of that folder named after
 * it (`StatusPill` in `display/status-pill.tsx`). The README repeats this
 * table with its reasons; `kit.test.ts` holds the two, and the folders, together.
 */
export const KIT_SHEETS = {
  actions: [
    'Button', 'IconButton', 'Input', 'Textarea', 'Select', 'PillTabs', 'Switch', 'Checkbox', 'Radio', 'Slider', 'SearchTrigger',
  ],
  display: [
    'StatusDot', 'StatusPill', 'Tag', 'Count', 'Kbd', 'Avatar', 'Progress', 'Skeleton', 'StatePanel',
    'Table', 'ListRow', 'SettingsRow', 'NotificationFeed',
  ],
  overlays: [
    'Dialog', 'Sheet', 'Drawer', 'Popover', 'Menu', 'ContextMenu', 'Tooltip', 'Toast', 'CommandPalette',
    'Island', 'TopBar', 'VerticalNav', 'NavItem', 'Tabs', 'Logo',
  ],
  conversation: [
    'MessageBubble', 'ReplyQuote', 'ToolCard', 'CodeBlock', 'QueuedTurnsPanel', 'Composer', 'ComposerContext', 'ContextRing', 'AskBox',
    'DecisionCard', 'PermissionCard', 'PlanCard', 'ElicitationCard',
  ],
  product: [
    'AgentHead', 'AgentTab', 'AgentWheel', 'HomeAgents', 'WorkspaceDetails', 'KanbanColumn', 'KanbanCard',
    'QuotaRings', 'QuotaPanel', 'HorizonScene', 'ScenePlaque', 'BrainPage',
  ],
} as const satisfies Record<string, readonly string[]>;

export type KitFamily = keyof typeof KIT_SHEETS;
