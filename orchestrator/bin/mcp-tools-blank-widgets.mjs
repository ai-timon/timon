/**
 * MCP tools of the blank widgets (`plugins/blank-widget`): the cards a person
 * adds to their cockpit for an agent to fill. The daemon decides whose widgets
 * a mission reaches and which of them it may write; this file only relays.
 */

const BASE = '/api/plugins/blank-widget/widgets';

/** A 404 that is not the route's own `not_found`: the package is off or removed. */
async function relay(promise) {
  try {
    return await promise;
  } catch (err) {
    const text = String(err?.message ?? '');
    if (/ → 404 /.test(text) && !/not_found/.test(text)) throw new Error('the plugin blank-widget is off or removed on this Timon: it has no blank widget to fill');
    throw err;
  }
}

function widgetPath(id) {
  if (typeof id !== 'string' || !id) throw new Error('id is required: read it with widgets_blank_get');
  return `${BASE}/${encodeURIComponent(id)}`;
}

export const tools = [
  {
    name: 'widgets_blank_get',
    title: 'Read the blank widgets',
    description:
      'The blank widgets your user added to their cockpit for an agent to fill. Without `id`: the list (id, title, '
      + '`status` blank or filled, `author` agent, `updatedAt`, and `writable`: whether you may fill it). With `id`: one '
      + 'widget, plus its `html` when you wrote it, to change it rather than start again. An empty list means the user '
      + 'has none: they add one from the widget window of the cockpit ("Blank widget"), you cannot.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'A widget id. Default: list them all.' } },
      additionalProperties: false,
    },
  },
  {
    name: 'widgets_blank_write',
    title: 'Fill a blank widget',
    description:
      'Fills a blank widget of your user\'s cockpit with an HTML page, or replaces the page you wrote there. Only when '
      + 'they asked for it. The page stays after your mission, with your name and the date. Give exactly one of `html` '
      + '(the whole document, at most 512 KiB) or `path` (absolute path of an .html file under your working directory, '
      + 'outside hidden folders). It runs in the isolated frame of ui_render: inline <style> and <script> only, images '
      + 'as data: URLs, no network. It is a snapshot: nothing refreshes it but another call, so show the date of the '
      + 'figures. A card is often 300 px wide and scrolls: use fluid widths, leave the page background unset, and take '
      + 'the theme\'s colours from the CSS variables `--color-text-primary`, `--color-text-secondary` and '
      + '`--color-background-tertiary`. A widget another agent filled is refused (`held_by_another_agent`): the user '
      + 'empties it from the card first.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'The widget id, from widgets_blank_get.' },
        html: { type: 'string', description: 'The whole HTML document. Exclusive with `path`.' },
        path: { type: 'string', description: 'Absolute path of an HTML file under your working directory. Exclusive with `html`.' },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
];

function inMission(env, tool) {
  if (!env.missionId) throw new Error(`${tool} only works inside a mission (TIMON_MISSION_ID is not set)`);
}

export const handlers = {
  async widgets_blank_get(args, { call, env }) {
    inMission(env, 'widgets_blank_get');
    if (args.id === undefined) return await relay(call('GET', BASE));
    return (await relay(call('GET', widgetPath(args.id)))).widget;
  },
  async widgets_blank_write(args, { call, env, hostFiles }) {
    inMission(env, 'widgets_blank_write');
    if (args.path !== undefined && !hostFiles) throw new Error('path is not available over the remote MCP endpoint: pass html instead');
    const body = {};
    for (const key of ['html', 'path']) if (args[key] !== undefined) body[key] = args[key];
    return (await relay(call('PUT', `${widgetPath(args.id)}/content`, body))).widget;
  },
};
