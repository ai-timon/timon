#!/usr/bin/env node
/**
 * Sets the address of the relay Timon runs for everyone, and whether it is open.
 * For whoever runs Timon's servers: it writes the two files that name the relay
 * (`src/shared-relay.json`, and the hosts this package may call), then builds.
 *
 *   node plugins/mobile-app/scripts/shared-relay.mjs                               what it is now
 *   node plugins/mobile-app/scripts/shared-relay.mjs https://relay.example.com     another address
 *   node plugins/mobile-app/scripts/shared-relay.mjs open                          people can choose it
 *   node plugins/mobile-app/scripts/shared-relay.mjs close                         "coming soon" again
 *
 * An address and `open` or `close` go together in one call. The change reaches
 * people with the next version of Timon. Once phones are paired, a new address
 * disconnects them: moving the server behind the same name does not.
 * The server itself: remote-phone/relay-vps in the ai-timon/timon-mobile-app repository.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PACKAGE = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The two files after the change; throws on an address a phone could not use. `relay` and `manifest` are their text. */
export function changed(relay, manifest, args) {
  const now = JSON.parse(relay);
  const next = { ...now };
  for (const arg of args) {
    if (arg === 'open' || arg === 'close') { next.open = arg === 'open'; continue; }
    const url = URL.canParse(arg) ? new URL(arg) : null;
    if (url?.protocol !== 'https:' || url.port || url.href !== `${url.origin}/`) throw new Error(`not an address like https://relay.example.com: ${arg}`);
    next.origin = url.origin;
  }
  const host = (origin) => `"host": "${new URL(origin).hostname}"`;
  if (!manifest.includes(host(now.origin))) throw new Error(`package.json does not name ${now.origin}`);
  return { next, relay: `${JSON.stringify(next, null, 2)}\n`, manifest: manifest.replace(host(now.origin), host(next.origin)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const files = { relay: join(PACKAGE, 'src', 'shared-relay.json'), manifest: join(PACKAGE, 'package.json') };
  const args = process.argv.slice(2);
  try {
    const { next, relay, manifest } = changed(readFileSync(files.relay, 'utf8'), readFileSync(files.manifest, 'utf8'), args);
    if (args.length) {
      writeFileSync(files.relay, relay);
      writeFileSync(files.manifest, manifest);
      execFileSync(process.execPath, [resolve(PACKAGE, '../../scripts/build-package.mjs'), PACKAGE], { stdio: 'inherit' });
    }
    if (args.some((arg) => arg === 'open' || arg === 'close')) console.log('Also update public-docs/docs/usage/mobile-app.md: the "Timon relay" row, the pairing headings and the description.');
    console.log(`${next.origin} (${next.open ? 'open' : 'closed: shown as coming soon'})`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
