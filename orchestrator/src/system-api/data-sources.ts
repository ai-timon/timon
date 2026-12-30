/** System area `data-sources`: the live figures of Timon and of its plugins, read for one named account. */
import { cleanFigures, listDataSources, onDataSourceChange, readDataSource, type DataSourceListener } from '../data-sources/registry.js';
import type { SystemScope } from './index.js';

export function open({ ctx }: SystemScope) {
  return {
    /** What this account may show. */
    list: listDataSources,
    /** The value this account may see. Reads the source only when its interval is over: call it as often as needed. */
    read: readDataSource,
    /** Figures that come from elsewhere, held to the same bounds, secrets masked. Throws on anything else. */
    clean: cleanFigures,
    /** Heard until the package unloads: a source moved, came or went. */
    onChange(listener: DataSourceListener): void { ctx.effect(() => onDataSourceChange(listener)); },
  };
}
