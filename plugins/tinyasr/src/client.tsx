/**
 * Browser half: the TinyASR engine and its settings, registered in
 * `dictation.engine` like any plugin's. Recognition runs here, in a worker of
 * the window: no sound leaves it (`egress: none`).
 */
import { installPackageStyles, scopedToPackage, type ClientContext } from '@timon/system';
import css from 'timon:styles';
import { createEngine, ENGINE_ID } from './client/engine.js';
import { panelOf } from './client/panel.js';
import { createRecognizer } from './client/recognizer.js';
import { createStore } from './client/store.js';

const PLUGIN = 'tinyasr';

export function apply(ctx: ClientContext): void {
  const store = createStore(ctx.api);
  const recognizer = createRecognizer(store.read);
  ctx.effect(() => installPackageStyles(PLUGIN, css));
  ctx.effect(() => () => recognizer.close());
  ctx.slots.register(
    { slot: 'dictation.engine', key: ENGINE_ID, dictation: createEngine(store, recognizer) },
    scopedToPackage(PLUGIN, panelOf(store)),
  );
}
