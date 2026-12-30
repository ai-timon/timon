/**
 * What an agent driving the screen may do in each part of this interface, when a superadmin opened Timon to computer
 * use under protection (`computer_use.timon_access` = `protected`).
 *
 * The desktop app enforces it (desktop/src/preload.cts and computer-use-timon-surface.ts); the interface only declares
 * its regions, in the page:
 *
 * - `act`: clicks and keys reach it. Only for what grants nothing: moving around, lists, boards;
 * - `see`: it shows in a capture and scrolls, nothing more. A conversation belongs here: what is written in its
 *   composer counts as the person's own words;
 * - `none`: painted out and refused, whatever it contains. For what grants a right, answers for the person or shows a
 *   secret.
 *
 * What declares nothing is `none`, so the lists below only ever open. Before adding to them, ask what an agent that
 * wants its own request approved could do there.
 */
export type ComputerAccess = 'act' | 'see' | 'none';

/** Read by the desktop app under this exact name. */
export const COMPUTER_ACCESS_ATTRIBUTE = 'data-computer-access';

/** On `<html>`: this interface declares its regions, in this version of the contract. Without it the page is refused whole. */
export const COMPUTER_GUARD_PROPS = { 'data-computer-guard': '1' } as const;

export type ComputerAccessProps = { readonly [COMPUTER_ACCESS_ATTRIBUTE]: ComputerAccess };

export const computerAccess = (access: ComputerAccess): ComputerAccessProps => ({ [COMPUTER_ACCESS_ATTRIBUTE]: access });

/** Kept to the person: a card that asks for a right or an answer, a permission mode, a secret. Nothing inside opens it again. */
export const PERSON_ONLY: ComputerAccessProps = computerAccess('none');

/** Exact paths. A page below one of them is another page: `/kanban/pipelines` sets permission modes, `/kanban` does not. */
const ROUTES: Readonly<Record<string, ComputerAccess>> = {
  '/': 'act',
  '/dashboard': 'act',
  '/missions': 'act',
  '/events': 'act',
  '/kanban': 'act',
  '/activity': 'see',
  '/agents': 'see',
  '/agents-grid': 'see',
  '/bots': 'see',
  '/brain': 'see',
  '/chat': 'see',
  '/company': 'see',
  '/dreams': 'see',
  '/memory': 'see',
  '/messages': 'see',
  '/multichat': 'see',
  '/notifications': 'see',
  '/skills': 'see',
};

/** Contents of an island other than its page, by type. Files, terminals and browsers stay closed. */
const ISLANDS: Readonly<Record<string, ComputerAccess>> = {
  '@timon/missions:chat': 'see',
  '@timon/agents:skill': 'see',
};

/** Cards of the boards and rails, by placement id. The files, the secrets, the network, Git, Docker and MCP stay closed. */
const WIDGETS: Readonly<Record<string, ComputerAccess>> = {
  // The chat's list of missions: stopping one asks in a dialog, which stays closed.
  'plugin:@timon/missions:Missions': 'act',
  'plugin:@timon/missions:recent': 'act',
  'plugin:@timon/missions:delegations': 'act',
  'plugin:@timon/ui-layout:clock': 'act',
  'plugin:@timon/agents:working': 'see',
  'plugin:@timon/agents:notifications': 'see',
};

/** Cards of a whole package, for the packages whose cards are named at run time. */
const WIDGET_PACKAGES: Readonly<Record<string, ComputerAccess>> = {
  projects: 'act',
  kanban: 'see',
  workflows: 'see',
  dreams: 'see',
  notifications: 'see',
  'agent-chat': 'see',
};

/** Packages whose dialogs and menus may be looked at, to walk someone through them. Never touched: a dialog commits. */
const VISIBLE_PANELS: ReadonlySet<string> = new Set(['kanban', 'projects', 'dreams', 'company', 'vault']);

const listed = <T,>(table: Readonly<Record<string, T>>, key: string): T | undefined =>
  (Object.hasOwn(table, key) ? table[key] : undefined);

export function accessOfRoute(pathname: string | null): ComputerAccess {
  if (pathname === null) return 'none';
  return listed(ROUTES, pathname.replace(/\/+$/, '') || '/') ?? 'none';
}

export function accessOfIsland(type: string): ComputerAccess {
  return listed(ISLANDS, type) ?? 'none';
}

export function accessOfWidget(placementId: string): ComputerAccess {
  const pkg = /^plugin:([^:]+):/.exec(placementId)?.[1];
  return listed(WIDGETS, placementId) ?? (pkg ? listed(WIDGET_PACKAGES, pkg) : undefined) ?? 'none';
}

/** A dialog, a menu or a popover: `null` when the product paints it, outside any package. */
export function accessOfPanel(packageId: string | null): ComputerAccess {
  return packageId !== null && VISIBLE_PANELS.has(packageId) ? 'see' : 'none';
}
