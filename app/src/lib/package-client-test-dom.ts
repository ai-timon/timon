/**
 * The browser half of a package signed by Timon, from the `lib/client.js` it
 * ships (and the parts it loads on demand), bound to the app's own modules as the platform binds it. Import it
 * once the test's DOM is up. It is handed over in the shape of a bundled half,
 * so a test mounts it with `mountBundledClients`, permissions included.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ComponentType } from 'react';
import type { WidgetOptions } from '@/lib/plugin-host/slots';
import type { BundledClientPlugin } from '@/plugins-client/types';

type PackageModule = { apply(ctx: unknown): void | (() => void) };
type Manifest = { timon: { id: string; permissions?: string[]; client: { slots: string[] } } };

const loaded = new Map<string, Promise<BundledClientPlugin>>();

export function packageClient(name: string): Promise<BundledClientPlugin> {
  const known = loaded.get(name);
  if (known) return known;
  const loading = load(name);
  loaded.set(name, loading);
  return loading;
}

type Registered = { slot: string; key?: string; widget?: WidgetOptions; Component: ComponentType };

/** What the package registers, without a slot registry: for a test that paints one of its cards itself. */
export async function packageSurfaces(name: string): Promise<{ surfaces: Registered[]; dispose: () => void }> {
  const surfaces: Registered[] = [];
  const leave: Array<() => void> = [];
  const client = await packageClient(name);
  client.apply({
    register: (options: Omit<Registered, 'Component'>, Component: ComponentType) => { surfaces.push({ ...options, Component }); return () => {}; },
    onDispose: (dispose: () => void) => { leave.push(dispose); },
  } as never);
  return { surfaces, dispose: () => { for (const dispose of leave.reverse()) dispose(); } };
}

async function load(name: string): Promise<BundledClientPlugin> {
  const dir = resolve(process.cwd(), '..', 'plugins', name);
  const { timon } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Manifest;
  const { UI_KIT } = await import('@/lib/plugin-host/ui-kit');
  const { Slot, SlotKeyed } = await import('@/lib/plugin-host/render');
  const modules: Record<string, unknown> = {
    react: await import('react'),
    'react-dom': await import('react-dom'),
    '@timon/ui': { ...UI_KIT, Slot, SlotKeyed },
    '@timon/system': await import('@/lib/plugin-host/system-kit'),
  };
  (globalThis as Record<string, unknown>).__timonPackageModules = modules;
  const bound = (file: string) => readFileSync(join(dir, 'lib', file), 'utf8')
    // A part is asked for by its address on the app: here, the file beside this one.
    .replaceAll(`"/api/ui/plugin-bundles/${timon.id}/`, '"./')
    .replace(/^import (\{[^}]*\}|\w+) from "([^"]+)";$/gm, (_line, names: string, module: string) => {
      if (!(module in modules)) throw new Error(`${name}: \`${module}\` is not served by the platform`);
      return `const ${names.replace(/ as /g, ': ')} = globalThis.__timonPackageModules[${JSON.stringify(module)}];`;
    });
  const tmp = mkdtempSync(join(tmpdir(), `timon-package-${name}-`));
  // Until the process ends: a part is read when its screen opens.
  process.once('exit', () => rmSync(tmp, { recursive: true, force: true }));
  writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
  for (const file of readdirSync(join(dir, 'lib')).filter((entry) => /^client.*\.js$/.test(entry))) writeFileSync(join(tmp, file), bound(file));
  const module = await import(pathToFileURL(join(tmp, 'client.js')).href) as PackageModule;
  return {
    module: timon.id,
    permissions: timon.permissions as BundledClientPlugin['permissions'],
    apply(ctx) {
      const effect = (setup: () => void | (() => void)) => {
        const leave = setup();
        if (leave) ctx.onDispose(leave);
      };
      const dispose = module.apply({ id: timon.id, slots: { register: ctx.register }, realtime: ctx.realtime, effect });
      if (dispose) ctx.onDispose(dispose);
    },
  };
}
