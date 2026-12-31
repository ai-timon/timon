/** System area `data-sources`: live figures available to a named account. */
import type { PluginJsonValue } from '../src/contract/integration.js';

export type DataSourceInfo = {
  id: string;
  title: string;
  description: string;
  plugin: string | null;
  refreshSeconds: number;
  sample: PluginJsonValue;
};

export type DataSourceReading = {
  status: 'live' | 'waiting' | 'failing' | 'off' | 'denied';
  title: string | null;
  at: number | null;
  value: PluginJsonValue;
};

/** A null owner means the change may concern any account. */
export type DataSourceListener = (id: string, ownerUserId: string | null) => void;

export type SystemDataSources = {
  list: (ownerUserId: string) => DataSourceInfo[];
  read: (ownerUserId: string, id: string) => Promise<DataSourceReading>;
  clean: (value: unknown) => PluginJsonValue;
  onChange: (listener: DataSourceListener) => void;
};
