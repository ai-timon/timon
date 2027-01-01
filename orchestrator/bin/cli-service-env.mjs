/**
 * The ports the installed packaged service gives its daemon, read back from the
 * definition `timon service install` wrote. The daemon's environment beats the
 * config file and a terminal inherits none of it: with a file that names no
 * port, the CLI answered the schema's 3000 while the daemon listened on the
 * port of its service.
 *
 * Plain files only, no compiled sources and no program run: `cli-api.mjs` needs
 * this before anything is loaded. `cli-service-env.test.ts` reads back what the
 * real renderers write.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/** Each variable taken from the service, and the config key that names the same thing. */
const CONFIG_KEYS = {
  PORT: 'daemon.listen.port',
  TIMON_APP_PORT: 'app.listen.port',
  TIMON_APP_ENABLED: 'app.enabled',
};

function readText(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

function readJson(file) {
  try {
    return JSON.parse(readText(file));
  } catch {
    return undefined;
  }
}

function assignments(text, pattern, decode = (value) => value) {
  return Object.fromEntries(Array.from((text ?? '').matchAll(pattern), (match) => [match[1], decode(match[2])]));
}

function linuxEnvironment(home, userHome) {
  // `packagedUnit` of `host/packaged-service.ts`: the unit is named after its home.
  const id = createHash('sha256').update(resolve(home)).digest('hex').slice(0, 24);
  const unit = readText(join(userHome, '.config', 'systemd', 'user', `timon-desktop-${id}.service`));
  return assignments(unit, /^Environment="([A-Z_]+)=([^"]*)"\r?$/gm);
}

function unescapeXml(value) {
  return value.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
}

function darwinEnvironment(home, userHome) {
  const agent = assignments(
    readText(join(userHome, 'Library', 'LaunchAgents', 'com.timon.daemon.plist')),
    /<key>([A-Z_]+)<\/key>\s*<string>([^<]*)<\/string>/g,
    unescapeXml,
  );
  // One label for every data directory: another home's agent says nothing about this one.
  if (agent.TIMON_HOME && resolve(agent.TIMON_HOME) === resolve(home)) return agent;
  // A LaunchDaemon keeps its environment in a launcher inside the home.
  return assignments(readText(join(home, 'run', 'timon-service.sh')), /^export ([A-Z_]+)='([^']*)'\r?$/gm);
}

function windowsEnvironment(home) {
  const launcher = readJson(join(home, 'run', 'timon-service.json'));
  if (launcher?.env && typeof launcher.env === 'object') return launcher.env;
  // The batch of the earlier revisions, until a reinstall replaces it.
  return assignments(readText(join(home, 'run', 'timon-service.cmd')), /^set "([A-Z_]+)=([^"]*)"\r?$/gm);
}

function usable(key, value) {
  if (key === 'TIMON_APP_ENABLED') return value === '0' || value === '1';
  return /^\d+$/.test(value) && Number(value) > 0 && Number(value) < 65536;
}

/** What the service installed for `home` sets; empty without one. */
export function installedServiceEnvironment(home, { platform = process.platform, userHome = homedir() } = {}) {
  let env = {};
  if (platform === 'linux') env = linuxEnvironment(home, userHome);
  else if (platform === 'darwin') env = darwinEnvironment(home, userHome);
  else if (platform === 'win32') env = windowsEnvironment(home);
  return Object.fromEntries(Object.keys(CONFIG_KEYS)
    .filter((key) => typeof env[key] === 'string' && usable(key, env[key]))
    .map((key) => [key, env[key]]));
}

/**
 * The part of it the config file of `home` does not decide: what a CLI takes
 * into its own environment before it reads the configuration, so that it never
 * rewrites the service on other ports.
 */
export function unnamedServiceEnvironment(home, options) {
  const config = readJson(join(home, 'timon.config.json'));
  const named = (path) => path.split('.').reduce((node, key) => node?.[key], config) !== undefined;
  return Object.fromEntries(Object.entries(installedServiceEnvironment(home, options))
    .filter(([key]) => !named(CONFIG_KEYS[key])));
}
