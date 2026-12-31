/**
 * MCP tools of the blank widgets (`plugins/blank-widget`): the cards a person
 * adds to their cockpit for an agent to fill. The daemon decides whose widgets
 * a mission reaches and which of them it may write; this file only relays.
 *
 * Two tools for four gestures: the compact catalogue has no room for more names
 * (`mcp-compact.mjs`), and a page and its figures are often sent together.
 */

const BASE = '/api/plugins/blank-widget';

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
  return `${BASE}/widgets/${encodeURIComponent(id)}`;
}

export const tools = [
  {
    name: 'widgets_blank_get',
    title: 'Read the blank widgets',
    description:
      'The blank widgets your user added to their cockpit for an agent to fill. Without `id`: the list (id, title, '
      + '`status` blank or filled, `author` agent, `updatedAt`, `sources`, and `writable`: whether you may fill it). With '
      + '`id`: one widget, plus its `html` and `values` when you wrote it, to change it rather than start again. With '
      + '`sources: true`: the live data sources a page can show (missions, tasks, tokens, quotas, and those of the user\'s '
      + 'plugins), each with what its fields mean and a made-up sample of its value. An empty list means the user '
      + 'has none: they add one from the widget window of the cockpit ("Blank widget"), you cannot.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'A widget id. Default: list them all.' },
        sources: { type: 'boolean', description: 'List the live data sources instead of the widgets.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'widgets_blank_write',
    title: 'Fill a blank widget',
    description:
      'Fills a blank widget of your user\'s cockpit with an HTML page, or replaces the page you wrote there. Only when '
      + 'they asked for it. The page stays after your mission, with your name and the date. Give one of `html` '
      + '(the whole document, at most 512 KiB) or `path` (absolute path of an .html file under your working directory, '
      + 'outside hidden folders). It runs in the isolated frame of ui_render: inline <style> and <script> only, images '
      + 'as data: URLs, no network.\n'
      + 'Never write figures into the page: they would age. Name the live `sources` it shows (ids from widgets_blank_get '
      + 'with `sources: true`) and draw from `timon.onData(function (data) { … })`, called at once, then each time the '
      + 'values are read again while the card is on screen, with no reload and no agent. `data.sources[id]` is `{status, at, value}`: '
      + '`value` has the shape of the sample and is null until there is one; `at` is when it was read, in milliseconds; '
      + '`status` is live, waiting, failing, off or denied. Redraw everything from `data`, and show "no data yet" for a '
      + 'null value, never a zero.\n'
      + 'For figures no source provides, send `values` (an object, at most 64 KiB): the page reads them as `data.values`, '
      + 'and their date as `data.valuesAt`. `values` without `html` nor `path` replaces them alone and leaves the page as '
      + 'it is: that is the call to make from a routine or a trigger, as the same agent.\n'
      + 'A card is often 300 px wide and scrolls: use fluid widths, leave the page background unset, and take '
      + 'the theme\'s colours from the CSS variables `--color-text-primary`, `--color-text-secondary` and '
      + '`--color-background-tertiary`. A widget another agent filled is refused (`held_by_another_agent`): the user '
      + 'empties it from the card first.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'The widget id, from widgets_blank_get.' },
        html: { type: 'string', description: 'The whole HTML document. Exclusive with `path`.' },
        path: { type: 'string', description: 'Absolute path of an HTML file under your working directory. Exclusive with `html`.' },
        sources: {
          type: 'array', items: { type: 'string' }, maxItems: 8,
          description: 'With a page: the live sources it shows. Omitted, those of the page you replace are kept; [] removes them.',
        },
        values: { type: 'object', description: 'Figures of your own for `data.values`. They replace the previous ones whole.' },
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
    if (args.sources === true) return await relay(call('GET', `${BASE}/sources`));
    if (args.id === undefined) return await relay(call('GET', `${BASE}/widgets`));
    return (await relay(call('GET', widgetPath(args.id)))).widget;
  },
  async widgets_blank_write(args, { call, env, hostFiles }) {
    inMission(env, 'widgets_blank_write');
    if (args.path !== undefined && !hostFiles) throw new Error('path is not available over the remote MCP endpoint: pass html instead');
    const page = {};
    for (const key of ['html', 'path', 'sources']) if (args[key] !== undefined) page[key] = args[key];
    const { values } = args;
    // Without a page nor values, the route says what it expected.
    let answer = null;
    if (Object.keys(page).length || values === undefined) answer = await relay(call('PUT', `${widgetPath(args.id)}/content`, page));
    if (values !== undefined) answer = await relay(call('PUT', `${widgetPath(args.id)}/data`, { values }));
    return answer.widget;
  },
};
