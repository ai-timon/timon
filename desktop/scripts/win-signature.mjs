/**
 * Windows code signature with Azure Artifact Signing.
 *
 * No key file exists: the private key stays in Microsoft's HSM, and the signer
 * is the Azure session of the machine (`az login`; on CI, the OIDC login of the
 * release job). electron-builder signs the app and the installer itself from
 * `win.azureSignOptions`; this module covers what it cannot: signing a file
 * that the daemon's release manifest hashes (it must be signed before), and
 * checking what really came out.
 *
 * No dependency: imported by the daemon release staging and by
 * `scripts/release/build-package.mjs`.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

export const WIN_SIGN_ENV = {
  endpoint: 'TIMON_WIN_SIGN_ENDPOINT',
  account: 'TIMON_WIN_SIGN_ACCOUNT',
  profile: 'TIMON_WIN_SIGN_PROFILE',
};
/** The common name of the certificate, shown by Windows as the publisher. */
export const WIN_PUBLISHER = 'Timon';
/** Shipped with the signature of their own publisher, which stays (electron-builder.yml `win.signExts`). */
export const THIRD_PARTY_EXECUTABLES = ['node.exe'];

/** The signing settings, or null when none is given. A partial set is an error, never an unsigned build. */
export function winSigningConfig(env = process.env) {
  const names = Object.values(WIN_SIGN_ENV);
  const given = names.filter((name) => env[name]);
  if (!given.length) return null;
  if (given.length !== names.length) throw new Error(`${names.join(', ')} go together: set all three or none`);
  return {
    endpoint: env[WIN_SIGN_ENV.endpoint],
    account: env[WIN_SIGN_ENV.account],
    profile: env[WIN_SIGN_ENV.profile],
  };
}

/** The `--config.*` arguments that make electron-builder sign the app and the installer. */
export function electronBuilderSignArgs({ endpoint, account, profile }) {
  const option = (name, value) => `--config.win.azureSignOptions.${name}=${value}`;
  return [
    option('publisherName', WIN_PUBLISHER),
    option('endpoint', endpoint),
    option('codeSigningAccountName', account),
    option('certificateProfileName', profile),
  ];
}

const quoted = (value) => `'${String(value).replace(/'/g, "''")}'`;

/** The PowerShell that signs one file; the module is the one electron-builder installs for itself. */
export function signScript(file, { endpoint, account, profile }) {
  return [
    "$ErrorActionPreference = 'Stop'",
    'if (-not (Get-Module -ListAvailable -Name TrustedSigning)) { Install-Module -Name TrustedSigning -MinimumVersion 0.5.0 -Force -Repository PSGallery -Scope CurrentUser }',
    `Invoke-TrustedSigning -Endpoint ${quoted(endpoint)} -CodeSigningAccountName ${quoted(account)} -CertificateProfileName ${quoted(profile)} -FileDigest SHA256 -TimestampRfc3161 'http://timestamp.acs.microsoft.com' -TimestampDigest SHA256 -Files ${quoted(file)}`,
  ].join('; ');
}

function powershell(script, env = process.env) {
  // portability: PowerShell 7, only run when packaging for Windows on Windows
  const run = spawnSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', env, timeout: 15 * 60_000, maxBuffer: 16 * 1024 * 1024 });
  if (run.error) throw new Error(`pwsh: ${run.error.message}`);
  if (run.status !== 0) throw new Error(`pwsh failed (exit ${run.status ?? run.signal}): ${run.stderr.trim()}`);
  return run.stdout;
}

export function signWindowsFile(file, config, runner = powershell) {
  runner(signScript(file, config));
}

/** Reads each file's Authenticode signature; the paths travel in a variable, never in the script. */
export function readSignatures(files, runner = powershell) {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    '$report = @($env:TIMON_SIGNED_FILES -split "`n" | ForEach-Object { $s = Get-AuthenticodeSignature -LiteralPath $_; [pscustomobject]@{ path = $_; status = "$($s.Status)"; subject = "$($s.SignerCertificate.Subject)"; timestamped = [bool]$s.TimeStamperCertificate } })',
    'ConvertTo-Json -InputObject $report -Compress',
  ].join('; ');
  return JSON.parse(runner(script, { ...process.env, TIMON_SIGNED_FILES: files.join('\n') }));
}

/**
 * What a release requires: every executable carries a valid, timestamped
 * signature (without a timestamp it dies with the certificate, days later),
 * and Timon's own are signed by Timon.
 */
export function signatureProblems(report, files) {
  const problems = [];
  for (const file of files) {
    const found = report.find((entry) => entry.path === file);
    if (!found) { problems.push(`${file}: no signature was read`); continue; }
    if (found.status !== 'Valid') { problems.push(`${file}: signature ${found.status}`); continue; }
    if (!found.timestamped) problems.push(`${file}: not timestamped`);
    const name = file.split(/[\\/]/).pop().toLowerCase();
    if (!THIRD_PARTY_EXECUTABLES.includes(name) && !found.subject.startsWith(`CN=${WIN_PUBLISHER},`)) {
      problems.push(`${file}: signed by ${found.subject}, not ${WIN_PUBLISHER}`);
    }
  }
  return problems;
}

/** Every `.exe` under `dir`, links left alone. */
export function executablesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return executablesUnder(path);
    return entry.isFile() && entry.name.toLowerCase().endsWith('.exe') ? [path] : [];
  }).sort();
}

/**
 * Checks the installers and every executable of the unpacked app in
 * electron-builder's output; throws on the first build that misses one.
 */
export function checkWindowsSignatures(work, installers, read = readSignatures) {
  const unpacked = join(work, 'win-unpacked');
  const files = [...installers.map((name) => join(work, name)), ...executablesUnder(unpacked)];
  if (!installers.length || files.length === installers.length) throw new Error(`no installer or no executable under ${work}: cannot check the Windows signatures`);
  const problems = signatureProblems(read(files), files);
  if (problems.length) throw new Error(`a signed Windows package is required:\n  - ${problems.join('\n  - ')}`);
  return files.length;
}
