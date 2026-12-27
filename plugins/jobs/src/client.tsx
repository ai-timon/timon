/**
 * Browser half: the workstreams card of the cockpit.
 *
 * A plugin adds a widget to the cockpit on its own, with no change in the app:
 * 1. `package.json` declares `"kind": [..., "widget"]` and
 *    `"client": { "slots": ["cockpit.widget"] }`. The daemon refuses a manifest
 *    with one and not the other, and the browser refuses an undeclared slot.
 * 2. `apply` registers the component in that slot.
 * The app then lists the card in the cockpit's widget window, where the person
 * adds it. It draws the frame, the grip and the resizing, and keeps the place
 * under `plugin:jobs:workstreams`: changing the key would lose it. Declaring one
 * `*.widget` slot opens every other widget zone, so the card can also move to a
 * chat column or a sidebar.
 *
 * The card does not place itself: `placedByDefault` is for a surface that was
 * already on screen before it became a widget.
 */
import { installPackageStyles, scopedToPackage, type ClientContext } from '@timon/system';
import css from 'timon:styles';
import type { ComponentType } from 'react';
import { t } from './strings.js';
import { workstreamsWidget } from './workstreams/widget.js';

const PLUGIN = 'jobs';
const PICTO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5h9M4 12h13M4 17.5h6"/><path d="m16.5 17 1.8 1.8 3.2-3.6"/></svg>';

export function apply(ctx: ClientContext): void {
  ctx.effect(() => installPackageStyles(PLUGIN, css));
  ctx.slots.register({
    slot: 'cockpit.widget',
    key: 'workstreams',
    // Its header carries the project filter, so it paints its own frame.
    widget: { title: t('widget.title'), description: t('widget.description'), icon: PICTO, frame: 'none', height: 420, heightMode: 'fill', minHeight: 200 },
  }, scopedToPackage(PLUGIN, workstreamsWidget(ctx)) as ComponentType);
}
