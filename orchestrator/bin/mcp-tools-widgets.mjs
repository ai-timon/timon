/**
 * MCP tools on the user's widget arrangement (CLI `timon widgets …`): read it,
 * propose another one, save it as a preset.
 *
 * The screen is never changed from here. `widgets_propose` raises a card in the
 * mission's conversation; the user applies or ignores it, and the answer comes
 * back as a message. Only a preset is written directly. The daemon resolves
 * whose arrangement it is from the mission token: the mission owner's, never a
 * parameter.
 */

/** Said by the widget and island tools alike: what an omitted view means. */
export const VIEW_DEFAULT = 'Omit both view and project for the page the user is looking at right now (they drive this mission or are on '
  + 'a call with it): the answer names it, with viewFrom "current-page". When that is unknown, "/chat" of THIS mission '
  + '(viewFrom "default"). Proposing from something you read: pass back its view and project, they may have moved since.';

const viewProp = {
  type: 'string',
  description: `View pathname: "/" (cockpit), "/chat", "/agents", or another listed in widgets_get.views. ${VIEW_DEFAULT}`,
};
const projectProp = {
  type: 'string',
  description: 'Project of the view. Default: the one of the current page when view is omitted too, else your agent\'s project for /chat and none elsewhere. "" = no project.',
};

export const stacksProp = {
  type: 'array',
  description: 'Stacks of ordered widget ids. List all members in one vertical zone in zones. active selects a member; default is the first.',
  items: {
    type: 'object',
    properties: {
      widgets: { type: 'array', items: { type: 'string' }, minItems: 2 },
      active: { type: 'string' },
    },
    required: ['widgets'],
    additionalProperties: false,
  },
};

export const columnWidgetsProp = {
  type: 'object',
  description: 'Column widget id to {tabs: [{id, name?}], active?}. List 1 to 8 tabs; each id has 1 to 8 lowercase letters or digits. Fill them in zones as columns.<widget-key>.<tab-id>, e.g. columns.column.1 for plugin:@timon/ui-layout:column.',
  additionalProperties: {
    type: 'object',
    properties: {
      tabs: {
        type: 'array',
        minItems: 1,
        maxItems: 8,
        items: {
          type: 'object',
          properties: { id: { type: 'string', pattern: '^[a-z0-9]{1,8}$' }, name: { type: 'string', maxLength: 40 } },
          required: ['id'],
          additionalProperties: false,
        },
      },
      active: { type: 'string' },
    },
    required: ['tabs'],
    additionalProperties: false,
  },
};

export const tools = [
  {
    name: 'widgets_get',
    title: 'Read the widget layout',
    description:
      'Reads widget zones and ordered cards for one view and project. Cards sharing stack are tabs of one frame; shown marks '
      + 'the front tab. column_widgets lists the tabs and active tab of each Column, including the chat and project side '
      + 'columns. islandWidgets lists widgets shown as tiles; on the cockpit, gauche/centre/droite say which cards are on '
      + 'the page, not where. The catalog and palette give the ids you may place. Use islands_get for tile positions, '
      + 'splits, popups and tile tabs. A page the user has not opened yet reports no side columns nor grid.',
    inputSchema: { type: 'object', properties: { view: viewProp, project: projectProp } },
  },
  {
    name: 'widgets_propose',
    title: 'Propose a widget layout',
    description:
      'Proposes a new widget arrangement to the user (CLI `timon widgets propose`). Nothing changes on screen until they '
      + 'click Apply on the card shown in THIS conversation; their decision comes back to you as a message. Returns '
      + '{status: "pending"}: never propose the same arrangement twice. Declarative: each zone listed in `zones` holds '
      + 'EXACTLY the given widget ids in that order (a card left out of a listed zone goes back to the palette unless '
      + 'listed elsewhere); unlisted zones are left alone. `remove` takes cards out of widget zones; on the cockpit it also '
      + 'closes their tile. `stacks` groups widgets as tabs within a vertical zone. `column_widgets` sets the tabs of a '
      + 'Column, and `zones` fills those tabs in the same card. On the cockpit, a card added to gauche/centre/droite opens '
      + 'as a new tile. To place, split, resize, move or close tiles, use islands_propose; its `widgets` field accepts '
      + 'these same changes. Use ids and zones from widgets_get only: unknown ones, widgets of a plugin the user was not '
      + 'granted, and a card without a compact form in `topbar.widget` are refused.',
    inputSchema: {
      type: 'object',
      properties: {
        view: viewProp,
        project: projectProp,
        zones: {
          type: 'object',
          description: 'Zone id → complete ordered widget ids. Example: {"columns.column.1": ["plugin:git:branches"]}.',
          additionalProperties: { type: 'array', items: { type: 'string' } },
        },
        remove: { type: 'array', items: { type: 'string' }, description: 'Widget ids taken out of the interface.' },
        stacks: stacksProp,
        column_widgets: columnWidgetsProp,
        note: { type: 'string', description: 'Plain text shown on the card: why this arrangement (max 300 characters).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'widgets_preset_save',
    title: 'Save a widget layout preset',
    description:
      'Saves the CURRENT arrangement of a view as a named preset of the user\'s Layouts menu (CLI `timon widgets '
      + 'preset-save`). Direct, no card: it changes nothing on screen. 12 presets per view, names up to 40 characters; '
      + 'an existing name is refused unless `replace` is true. To save an arrangement you proposed, wait until the user '
      + 'applied it.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Preset name (max 40 characters).' },
        view: viewProp,
        project: projectProp,
        replace: { type: 'boolean', description: 'Overwrite the preset of the same name.' },
      },
      required: ['name'],
      additionalProperties: false,
    },
  },
];

function targetQuery(args) {
  const qs = new URLSearchParams();
  if (typeof args.view === 'string') qs.set('view', args.view);
  if (typeof args.project === 'string') qs.set('project', args.project);
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export const handlers = {
  async widgets_get(args, { call }) {
    return await call('GET', `/api/widgets${targetQuery(args)}`);
  },
  async widgets_propose(args, { call, env }) {
    if (!env.missionId) throw new Error('widgets_propose only works inside a mission (TIMON_MISSION_ID is not set)');
    const body = {};
    for (const key of ['view', 'project', 'zones', 'remove', 'stacks', 'column_widgets', 'note']) {
      if (args[key] !== undefined) body[key] = args[key];
    }
    const r = await call('POST', '/api/widgets/proposals', body);
    return { id: r.id, status: r.status, view: r.view, project: r.project, viewFrom: r.viewFrom, message: r.message };
  },
  async widgets_preset_save(args, { call }) {
    const body = { name: args.name };
    for (const key of ['view', 'project', 'replace']) {
      if (args[key] !== undefined) body[key] = args[key];
    }
    return await call('POST', '/api/widgets/presets', body);
  },
};
