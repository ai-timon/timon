/** The routes of the Mobile app tab. A person only; what touches the whole computer is an administrator's, at this computer. */
import type { Request, Response, Router } from 'express';
import type { Connection } from './connection.js';
import { TOKEN_URL } from './host/cloudflare.js';
import { timon, type Context } from './timon.js';

type Deps = { connection: Connection; silence: (owner: string, device: string) => Promise<void>; directPhones: (req: Request) => Promise<unknown[]> };
type Access = 'person' | 'administrator';

const SESSION = /^timon_session=[^;\s]+$/;

function codeOf(error: unknown): string | null {
  return error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : null;
}

export function registerScreenRoutes(router: Router, ctx: Context, { connection, silence, directPhones }: Deps): void {
  const { z } = timon.kit;
  const changeBody = z.strictObject({
    on: z.boolean().optional(),
    via: z.enum(['shared', 'tailscale', 'cloudflare']).optional(),
  });
  const digitsBody = z.strictObject({ digits: z.string().regex(/^\d{6}$/) });
  const codeBody = z.strictObject({ code: z.string().min(1).max(64) });
  const terminalBody = z.strictObject({ on: z.boolean() });
  const silenceBody = z.strictObject({ device: z.string().min(1).max(128), account: z.string().min(1).max(128) });
  const tokenBody = z.strictObject({ token: z.string().min(1).max(400) });
  const installBody = z.strictObject({ token: z.string().min(1).max(400), account: z.string().min(1).max(64), move: z.boolean().optional() });

  /** Turning access on, or changing the relay, exposes the computer: never through a paired device. */
  const administers = (req: Request): boolean => ctx.user()?.is_superadmin === true && timon.identity.isSessionAuth(req.auth);

  const route = (method: 'get' | 'post' | 'delete', path: string, access: Access, run: (req: Request) => Promise<unknown>): void => {
    router[method](path, async (req: Request, res: Response) => {
      res.setHeader('cache-control', 'no-store');
      if (ctx.caller()?.kind !== 'person' || !ctx.user()) { res.status(403).json({ error: 'person_required' }); return; }
      if (access === 'administrator' && !administers(req)) { res.status(403).json({ error: 'administrator_required' }); return; }
      try {
        res.json((await run(req)) ?? { ok: true });
      } catch (error) {
        const code = codeOf(error);
        if (error instanceof z.ZodError) { res.status(400).json({ error: 'request_invalid' }); return; }
        if (!code) ctx.log.warn(`[mobile-app] ${error instanceof Error ? error.message : 'request failed'}`);
        res.status(code === 'terminal_refused' ? 403 : code ? 409 : 500).json({ error: code ?? 'internal' });
      }
    });
  };

  const refuse = (code: string): never => { throw Object.assign(new Error(code), { code }); };
  const me = (): string => ctx.user()?.id ?? refuse('person_required');
  /** A phone paired before owners were recorded is the administrator's to settle. */
  const mayTouch = (owner: string | null): boolean => owner === me() || ctx.user()?.is_superadmin === true;
  const pairingIsMine = (): boolean => connection.bridge.state().pairing.owner === me();
  const ownPhone = (id: string): void => {
    const phone = connection.bridge.state().phones.find((row) => row.id === id);
    if (!phone || !mayTouch(phone.owner)) refuse('phone_not_found');
  };

  route('get', '/state', 'person', async (req) => {
    const { enabled, connected, problem, since, machine, phones, pairing } = connection.bridge.state();
    const active = ['scan', 'digits', 'checked', 'redeeming'].includes(pairing.step);
    const { owner: pairingOwner, ...step } = pairing;
    return {
      ...connection.view(),
      administers: administers(req),
      /** Timon hands the code of a new device to a session of this computer only. */
      here: timon.identity.isSessionAuth(req.auth),
      cloudflareTokenUrl: TOKEN_URL,
      // `relay_changed`: the choice of the relay is explicit here, there is nothing to tell.
      relay: { enabled, connected, problem: connection.waitProblem() ?? (problem === 'relay_changed' ? null : problem), since, machine },
      phones: phones.filter((phone) => mayTouch(phone.owner)).map(({ owner, relay, ...phone }) => ({ ...phone, mine: owner === me(), elsewhere: relay !== null && relay !== connection.view().origin })),
      directPhones: await directPhones(req),
      // Someone else's pairing: its name and its attempts are theirs.
      pairing: pairingOwner === me() ? step : { step: active ? 'busy' : 'idle' },
    };
  });
  route('post', '/connection', 'administrator', (req) => connection.change(changeBody.parse(req.body)));
  route('post', '/retry', 'person', () => connection.retry());
  route('post', '/repair', 'administrator', () => connection.repair());
  route('post', '/cloudflare/accounts', 'administrator', async (req) => ({ accounts: await connection.accounts(tokenBody.parse(req.body).token) }));
  route('post', '/cloudflare/install', 'administrator', async (req) => {
    const { token, account, move } = installBody.parse(req.body);
    await connection.install(token, account, move === true);
  });

  route('post', '/pairing', 'person', async (req) => {
    if (!timon.identity.isSessionAuth(req.auth)) refuse('here_required');
    const { step } = connection.bridge.state().pairing;
    if (['digits', 'checked', 'redeeming'].includes(step) && !pairingIsMine()) refuse('pairing_busy');
    return connection.bridge.startPairing(me());
  });
  route('post', '/pairing/digits', 'person', async (req) => {
    if (!pairingIsMine()) refuse('pairing_expired');
    return connection.bridge.checkDigits(digitsBody.parse(req.body).digits);
  });
  route('post', '/pairing/finish', 'person', async (req) => {
    if (!pairingIsMine()) refuse('pairing_expired');
    return connection.bridge.finishPairing(codeBody.parse(req.body).code);
  });
  route('delete', '/pairing', 'person', async () => { if (pairingIsMine()) connection.bridge.cancelPairing(); });

  route('post', '/phones/:id/terminal', 'person', async (req) => {
    const id = String(req.params.id);
    ownPhone(id);
    // A "person" may also be a paired device: only a session of this computer grants a terminal.
    const cookie = req.headers.cookie?.split(';').map((part) => part.trim()).find((part) => SESSION.test(part));
    if (!cookie || req.headers.authorization || !timon.identity.isSessionAuth(req.auth) || req.headers['sec-fetch-site'] === 'cross-site') return refuse('terminal_refused');
    return connection.bridge.setTerminal(id, terminalBody.parse(req.body).on, me(), cookie);
  });
  route('delete', '/phones/:id', 'person', async (req) => {
    const id = String(req.params.id);
    ownPhone(id);
    return { ok: await connection.bridge.forget(id) };
  });
  // A phone over Tailscale is a device of Timon, disconnected there: what is left here is its notifications.
  route('post', '/phones/silence', 'person', (req) => {
    const { device, account } = silenceBody.parse(req.body);
    if (!mayTouch(account)) refuse('phone_not_found');
    return silence(account, device);
  });
}
