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
import type { BundledClientPlugin } from '@/plugins-client/types';

type PackageModule = { apply(ctx: unknown): void | (() => void) };
type Manifest = { timon: { id: string; permissions?: string[]; client: { slots: string[] } } };

type Loaded = { client: BundledClientPlugin; files: string };
const loaded = new Map<string, Promise<Loaded>>();

function loadOnce(name: string): Promise<Loaded> {
  const known = loaded.get(name);
  if (known) return known;
  const loading = load(name);
  loaded.set(name, loading);
  return loading;
}

export async function packageClient(name: string): Promise<BundledClientPlugin> {
  return (await loadOnce(name)).client;
}

/** A part the package loads on demand, by the name of the source file it comes from. */
export async function packagePart<T>(name: string, part: string): Promise<T> {
  const { files } = await loadOnce(name);
  const file = readdirSync(files).find((entry) => entry.startsWith(`client-${part}-`));
  if (!file) throw new Error(`${name}: no part \`${part}\` in lib/`);
  return await import(pathToFileURL(join(files, file)).href) as T;
}

/** The modules the platform serves, where a bound file finds them. */
async function platformModules(): Promise<Record<string, unknown>> {
  const { UI_KIT } = await import('@/lib/plugin-host/ui-kit');
  const { Slot, SlotKeyed } = await import('@/lib/plugin-host/render');
  const modules: Record<string, unknown> = {
    react: await import('react'),
    'react-dom': await import('react-dom'),
    '@timon/ui': { ...UI_KIT, Slot, SlotKeyed },
    '@timon/system': await import('@/lib/plugin-host/system-kit'),
  };
  (globalThis as Record<string, unknown>).__timonPackageModules = modules;
  return modules;
}

function bind(name: string, source: string, modules: Record<string, unknown>): string {
  return source.replace(/^import (\{[^}]*\}|\w+) from "([^"]+)";$/gm, (line, names: string, module: string) => {
    // A chunk two parts share.
    if (module.startsWith('./')) return line;
    if (!(module in modules)) throw new Error(`${name}: \`${module}\` is not served by the platform`);
    return `const ${names.replace(/ as /g, ': ')} = globalThis.__timonPackageModules[${JSON.stringify(module)}];`;
  });
}

/**
 * One source file of a package's browser half (`node-catalog.ts`), compiled as
 * the package is and bound the same way: what a screen is made of, that the
 * shipped client does not export.
 */
export async function packageSource<T>(name: string, file: string): Promise<T> {
  const root = resolve(process.cwd(), '..');
  const { buildSource } = await import(pathToFileURL(join(root, 'scripts', 'build-package.mjs')).href) as { buildSource(dir: string, file: string): Promise<string> };
  const source = bind(name, await buildSource(join(root, 'plugins', name), `src/${file}`), await platformModules());
  const tmp = mkdtempSync(join(tmpdir(), `timon-package-${name}-`));
  try {
    writeFileSync(join(tmp, 'source.mjs'), source);
    return await import(pathToFileURL(join(tmp, 'source.mjs')).href) as T;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

async function load(name: string): Promise<Loaded> {
  const dir = resolve(process.cwd(), '..', 'plugins', name);
  const { timon } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Manifest;
  const modules = await platformModules();
  // A part is asked for by its address on the app: here, the file beside this one.
  const bound = (file: string) => bind(name, readFileSync(join(dir, 'lib', file), 'utf8').replaceAll(`"/api/ui/plugin-bundles/${timon.id}/`, '"./'), modules);
  const tmp = mkdtempSync(join(tmpdir(), `timon-package-${name}-`));
  // Until the process ends: a part is read when its screen opens.
  process.once('exit', () => rmSync(tmp, { recursive: true, force: true }));
  writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
  for (const file of readdirSync(join(dir, 'lib')).filter((entry) => /^client.*\.js$/.test(entry))) writeFileSync(join(tmp, file), bound(file));
  const module = await import(pathToFileURL(join(tmp, 'client.js')).href) as PackageModule;
  const client: BundledClientPlugin = {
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
  return { client, files: tmp };
}
