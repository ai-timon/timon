/**
 * Routes of the blank widgets, under `/api/plugins/blank-widget`. Each names who
 * may call it by `auth.kind`, never by `isSuperadmin`: the daemon token is a
 * superadmin with a global view, and it is neither a person nor a mission.
 *
 * | Route                       | Who                                                       |
 * | --------------------------- | --------------------------------------------------------- |
 * | `GET /widgets`              | the account's session, or a mission that works for it     |
 * | `GET /widgets/:id`          | the same; the HTML goes back to the agent that wrote it   |
 * | `POST /widgets`             | the account's session                                     |
 * | `PATCH /widgets/:id`        | the account's session                                     |
 * | `POST /widgets/:id/empty`   | the account's session                                     |
 * | `DELETE /widgets/:id`       | the account's session                                     |
 * | `GET /widgets/:id/document` | the account's session: the HTML, under the host's policy  |
 * | `PUT /widgets/:id/content`  | a mission's token, under the rule below                   |
 * | `PUT /widgets/:id/data`     | the same: figures alone, into the page this agent wrote   |
 * | `GET /widgets/:id/data`     | the account's session: what the page redraws itself with  |
 * | `GET /sources`              | the account's session, or a mission that works for it     |
 *
 * Who writes: an agent whose mission works for the account the widget belongs
 * to, into a widget that is blank or that this same agent filled. Another
 * agent's content is replaced only once the person has emptied the widget, so
 * no agent can put its page under the name of another. An agent never creates,
 * renames, empties or deletes a widget.
 *
 * An agent names the live sources its page shows and sees a made-up sample of
 * each. The values go to the owner's session, read with the owner's rights.
 *
 * The HTML is stored with secrets masked and leaves through `documentHeaders`,
 * the policy of `ui_render`: a sandbox with an opaque origin and no network.
 */
import type { Request, Response } from 'express';
import { MAX_WIDGETS_PER_ACCOUNT, type Store, type WidgetRow, type WidgetSummary } from './store.js';
import type { Live } from './live.js';
import type { Context } from './timon.js';

type Caller = { owner: string; kind: 'person' } | { owner: string; kind: 'agent'; agent: string; missionId: string };

/** What the account's screens are told. */
export type Tell = { changed(owner: string): void; figures(owner: string, id: string): void };

export const MAX_SOURCES_PER_WIDGET = 8;

export function registerRoutes(ctx: Context, store: Store, live: Live, tell: Tell): void {
  const { agents, 'data-sources': catalogue, documents, identity, kit, secrets } = ctx.timon;
  const { changed } = tell;
  const { z } = kit;
  const router = ctx.router();

  // Shown as text in the card's header: one line, no control character.
  // eslint-disable-next-line no-control-regex
  const title = z.string().trim().min(1).max(120).refine((text) => !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(text), 'one line of text');
  const TitleBody = z.object({ title }).strict();
  const EmptyBody = z.object({}).strict();
  const ContentBody = z.object({
    html: z.string().min(1).optional(),
    path: z.string().min(1).max(4096).optional(),
    sources: z.array(z.string().min(1).max(100)).max(MAX_SOURCES_PER_WIDGET).optional(),
  }).strict().refine((body) => (body.html === undefined) !== (body.path === undefined), 'exactly one of html and path');
  const DataBody = z.object({ values: z.record(z.string(), z.unknown()) }).strict();

  const invalid = (res: Response, message: string): void => { res.status(400).json({ error: 'invalid_request', message }); };
  const missing = (res: Response): void => { res.status(404).json(kit.apiError('not_found', 'not_found')); };

  /** Who calls and for which account, or the refusal already sent. */
  function callerOf(req: Request, res: Response): Caller | null {
    const auth = req.auth;
    const user = ctx.user();
    if (!auth) { res.status(401).json({ error: 'unauthorized' }); return null; }
    if (user && identity.isPersonAuth(auth)) return { owner: user.id, kind: 'person' };
    if (user && auth.kind === 'api-token' && auth.missionId) {
      const mission = documents.mission(identity.viewerFromRequest(req), auth.missionId);
      if (mission) return { owner: user.id, kind: 'agent', agent: mission.agent_name, missionId: mission.id };
    }
    identity.forbidden(req, res, { kind: 'scope', reason: 'a blank widget is reached from its owner\'s session or by a mission that works for them' });
    return null;
  }

  function personOf(req: Request, res: Response): string | null {
    const caller = callerOf(req, res);
    if (!caller) return null;
    if (caller.kind === 'person') return caller.owner;
    identity.forbidden(req, res, { kind: 'scope', reason: 'only the owner\'s session adds, names, empties, deletes or displays a blank widget' });
    return null;
  }

  /** The widget the path names, for this account; an id of another shape or account reads like a missing one. */
  function widgetOf(req: Request, res: Response, owner: string): WidgetRow | null {
    const id = documents.DocumentId.safeParse(req.params.id);
    const row = id.success ? store.get(owner, id.data.toLowerCase()) : undefined;
    if (!row) { missing(res); return null; }
    return row;
  }

  /** An author that no longer exists holds nothing: nobody could ever update its widget. */
  const mayWrite = (row: Pick<WidgetSummary, 'author'>, agent: string): boolean =>
    row.author === null || row.author === agent || !agents.exists(row.author);

  function view(row: WidgetSummary, caller: Caller) {
    return {
      id: row.id,
      title: row.title,
      status: row.author === null ? 'blank' : 'filled',
      author: row.author,
      revision: row.revision,
      createdAt: row.created_at,
      updatedAt: row.filled_at,
      sources: row.sources,
      valuesAt: row.figures_at,
      ...(caller.kind === 'agent' ? { writable: mayWrite(row, caller.agent) } : {}),
    };
  }

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });

  router.get('/widgets', (req, res) => {
    const caller = callerOf(req, res);
    if (caller) res.json({ widgets: store.list(caller.owner).map((row) => view(row, caller)) });
  });

  router.get('/widgets/:id', (req, res) => {
    const caller = callerOf(req, res);
    const row = caller && widgetOf(req, res, caller.owner);
    if (!row) return;
    const own = caller.kind === 'agent' && row.author === caller.agent;
    res.json({
      widget: { ...view(row, caller), ...(own ? { html: row.html, values: row.figures === null ? null : JSON.parse(row.figures) as unknown } : {}) },
    });
  });

  router.get('/sources', (req, res) => {
    const caller = callerOf(req, res);
    if (caller) res.json({ sources: catalogue.list(caller.owner) });
  });

  router.post('/widgets', (req, res) => {
    const owner = personOf(req, res);
    if (!owner) return;
    const body = TitleBody.safeParse(req.body);
    if (!body.success) return invalid(res, 'expected { title }');
    const row = store.create(owner, body.data.title);
    if (!row) {
      res.status(409).json({ error: 'too_many_widgets', message: `at most ${MAX_WIDGETS_PER_ACCOUNT} blank widgets per account` });
      return;
    }
    identity.auditRequest(req, 'blank_widget.create', row.id);
    changed(owner);
    res.status(201).json({ widget: view(row, { owner, kind: 'person' }) });
  });

  /** One change a person makes to a widget of theirs, answered with the widget as it is now. */
  function change(action: string, run: (req: Request, res: Response, owner: string, id: string) => boolean) {
    return (req: Request, res: Response): void => {
      const owner = personOf(req, res);
      const row = owner && widgetOf(req, res, owner);
      if (!row || !run(req, res, owner, row.id)) return;
      identity.auditRequest(req, `blank_widget.${action}`, row.id);
      changed(owner);
      const now = store.get(owner, row.id);
      res.json(now ? { widget: view(now, { owner, kind: 'person' }) } : { ok: true });
    };
  }

  router.patch('/widgets/:id', change('rename', (req, res, owner, id) => {
    const body = TitleBody.safeParse(req.body);
    if (!body.success) { invalid(res, 'expected { title }'); return false; }
    return store.rename(owner, id, body.data.title);
  }));

  router.post('/widgets/:id/empty', change('empty', (req, res, owner, id) => {
    if (!EmptyBody.safeParse(req.body ?? {}).success) { invalid(res, 'expected an empty body'); return false; }
    return store.empty(owner, id);
  }));

  router.delete('/widgets/:id', change('delete', (_req, _res, owner, id) => store.remove(owner, id)));

  /** The agent that asks to write, and the widget it may write, or the refusal already sent. */
  function writerOf(req: Request, res: Response): { caller: Extract<Caller, { kind: 'agent' }>; row: WidgetRow } | null {
    const caller = callerOf(req, res);
    if (!caller) return null;
    if (caller.kind !== 'agent') {
      identity.forbidden(req, res, { kind: 'scope', reason: 'a blank widget is filled by an agent, from its own mission' });
      return null;
    }
    const row = widgetOf(req, res, caller.owner);
    if (!row) return null;
    if (mayWrite(row, caller.agent)) return { caller, row };
    res.status(409).json({
      error: 'held_by_another_agent',
      message: `${row.author} filled this widget: the user empties it from the card before another agent can fill it`,
    });
    return null;
  }

  router.put('/widgets/:id/content', (req, res) => {
    const writer = writerOf(req, res);
    if (!writer) return;
    const { caller, row } = writer;
    const body = ContentBody.safeParse(req.body);
    if (!body.success) return invalid(res, `expected { html | path, sources? }, at most ${MAX_SOURCES_PER_WIDGET} sources`);
    const own = row.author === caller.agent;
    const sources = [...new Set(body.data.sources ?? (own ? row.sources : []))];
    // One it already shows is kept while its plugin is off: the page is not worth losing it.
    const offered = new Set([...catalogue.list(caller.owner).map((source) => source.id), ...(own ? row.sources : [])]);
    const unknown = sources.filter((id) => !offered.has(id));
    if (unknown.length) {
      res.status(400).json({ error: 'unknown_source', message: `no live source ${unknown.join(', ')}: widgets_blank_get with \`sources\` lists them` });
      return;
    }
    let html = body.data.html;
    if (html === undefined) {
      const mission = documents.mission(identity.viewerFromRequest(req), caller.missionId);
      if (!mission) return missing(res);
      try {
        html = documents.readHtml(mission, body.data.path!, true);
      } catch (err) {
        if (!(err instanceof documents.HtmlFileError)) throw err;
        res.status(err.status).json({ error: err.code, ...(err.detail ? { message: err.detail } : {}) });
        return;
      }
    }
    if (Buffer.byteLength(html, 'utf8') > documents.MAX_HTML_BYTES) {
      res.status(413).json({ error: 'document_too_large', message: `at most ${documents.MAX_HTML_BYTES} bytes of HTML` });
      return;
    }
    store.fill(caller.owner, row.id, {
      html: secrets.redactText(html),
      author: caller.agent,
      missionId: caller.missionId,
      sources,
      keepFigures: own,
    });
    // The content stays out of the audit trail: it may quote what it should not.
    identity.auditRequest(req, 'blank_widget.fill', row.id);
    changed(caller.owner);
    res.json({ widget: view(store.get(caller.owner, row.id)!, caller) });
  });

  router.put('/widgets/:id/data', (req, res) => {
    const writer = writerOf(req, res);
    if (!writer) return;
    const { caller, row } = writer;
    // Figures are for a page that reads them: this agent's own, never one it takes over by sending some.
    if (row.author !== caller.agent) {
      res.status(409).json({ error: 'not_filled', message: 'fill this widget with widgets_blank_write first: its page reads the values' });
      return;
    }
    const body = DataBody.safeParse(req.body);
    if (!body.success) return invalid(res, 'expected { values }, an object');
    let figures: string;
    try {
      figures = JSON.stringify(catalogue.clean(body.data.values));
    } catch (err) {
      return invalid(res, `values: ${(err as Error).message}`);
    }
    store.setFigures(caller.owner, row.id, figures);
    identity.auditRequest(req, 'blank_widget.data', row.id);
    tell.figures(caller.owner, row.id);
    res.json({ widget: view(store.get(caller.owner, row.id)!, caller) });
  });

  router.get('/widgets/:id/data', async (req, res) => {
    const owner = personOf(req, res);
    const row = owner && widgetOf(req, res, owner);
    if (row) res.json(await live.snapshot(owner, row));
  });

  router.get('/widgets/:id/document', (req, res) => {
    const owner = personOf(req, res);
    const row = owner && widgetOf(req, res, owner);
    if (!row) return;
    if (row.html === null) return missing(res);
    res.status(200).set(documents.documentHeaders()).send(documents.injectBootstrap(row.html));
  });
}
