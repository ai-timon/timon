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

const loaded = new Map<string, Promise<BundledClientPlugin>>();

export function packageClient(name: string): Promise<BundledClientPlugin> {
  const known = loaded.get(name);
  if (known) return known;
  const loading = load(name);
  loaded.set(name, loading);
  return loading;
}

/** What the platform serves a package, by module name. */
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

/** `code` with its imports of the platform read from the app's own modules. */
function bind(name: string, modules: Record<string, unknown>, code: string): string {
  return code.replace(/^import (\{[^}]*\}|\w+) from "([^"]+)";$/gm, (line, names: string, module: string) => {
    // A chunk two parts share.
    if (module.startsWith('./')) return line;
    if (!(module in modules)) throw new Error(`${name}: \`${module}\` is not served by the platform`);
    return `const ${names.replace(/ as /g, ': ')} = globalThis.__timonPackageModules[${JSON.stringify(module)}];`;
  });
}

function moduleFolder(name: string): string {
  const tmp = mkdtempSync(join(tmpdir(), `timon-package-${name}-`));
  // Until the process ends: a part is read when its screen opens.
  process.once('exit', () => rmSync(tmp, { recursive: true, force: true }));
  writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
  return tmp;
}

/**
 * One source file of a package (`src/<file>`), bundled as the package's build
 * does it and bound like its shipped half: for a component the package does not
 * export. The caller names what it reads, since the app does not compile the
 * sources of a package.
 */
export async function packageSource<T>(name: string, file: string): Promise<T> {
  const modules = await platformModules();
  const { build } = await import('esbuild');
  const { outputFiles } = await build({
    entryPoints: [resolve(process.cwd(), '..', 'plugins', name, 'src', file)],
    bundle: true, write: false, format: 'esm', target: 'es2022', platform: 'browser', external: Object.keys(modules),
    jsx: 'transform', jsxFactory: 'createElement', jsxFragment: 'Fragment',
    alias: { 'lucide-react': resolve(process.cwd(), 'node_modules', 'lucide-react') },
  });
  const out = join(moduleFolder(name), 'source.js');
  writeFileSync(out, bind(name, modules, outputFiles[0]!.text));
  return await import(pathToFileURL(out).href) as T;
}

async function load(name: string): Promise<BundledClientPlugin> {
  const dir = resolve(process.cwd(), '..', 'plugins', name);
  const { timon } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Manifest;
  const modules = await platformModules();
  const bound = (file: string) => bind(name, modules, readFileSync(join(dir, 'lib', file), 'utf8')
    // A part is asked for by its address on the app: here, the file beside this one.
    .replaceAll(`"/api/ui/plugin-bundles/${timon.id}/`, '"./'));
  const tmp = moduleFolder(name);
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
