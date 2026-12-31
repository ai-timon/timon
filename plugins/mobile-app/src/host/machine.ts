/**
 * Name of this computer, as its owner reads it in the system settings. The phone shows it for this
 * machine, unless the person chose another name there.
 */
import { execFile } from 'node:child_process';
import { hostname } from 'node:os';
import type { Router } from 'express';
import type { Context } from '../timon.js';

const NAME_MAX = 60;

type Run = (file: string, args: string[]) => Promise<string>;
type NameSource = { platform?: NodeJS.Platform; run?: Run; host?: () => string };

const clean = (value: string | undefined) =>
  [...(value ?? '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, NAME_MAX).join('').trim();

/** Output of a system command, empty if it is missing, slow or refused. */
const read: Run = (file, args) =>
  new Promise((resolve) => {
    execFile(file, args, { timeout: 2_000, maxBuffer: 4_096, windowsHide: true }, (error, out) =>
      resolve(error ? '' : out),
    );
  });

/** Network name without its domain. Nothing for a name that says nothing: loopback, container, address. */
export function networkName(host: string | undefined): string {
  const label = clean(host).split('.')[0] ?? '';
  return !/\p{L}/u.test(label) || /^(localhost|[0-9a-f]{12})$/i.test(label) ? '' : label;
}

/** Node only knows the network name; the one the person typed needs a command, where the system has one. */
function givenName(platform: NodeJS.Platform, run: Run): Promise<string> {
  // portability: macOS only, by its fixed path; any failure falls back on os.hostname()
  if (platform === 'darwin') return run('/usr/sbin/scutil', ['--get', 'ComputerName']);
  // portability: Linux only; absent without systemd, where it falls back on os.hostname()
  if (platform === 'linux') return run('hostnamectl', ['--pretty']);
  return Promise.resolve('');
}

/** The name given by the person when the system has one, otherwise the network name; empty without either. */
export async function computerName({
  platform = process.platform,
  run = read,
  host = hostname,
}: NameSource = {}): Promise<string> {
  return clean(await givenName(platform, run)) || networkName(host());
}

export function registerMachine(router: Router, ctx: Pick<Context, 'caller'>, name = computerName): void {
  router.get('/machine', async (_req, res) => {
    res.setHeader('cache-control', 'no-store');
    if (ctx.caller()?.kind !== 'person') return res.status(403).json({ error: 'person_required' });
    try {
      res.json({ name: await name() });
    } catch {
      res.status(500).json({ error: 'internal' });
    }
  });
}
