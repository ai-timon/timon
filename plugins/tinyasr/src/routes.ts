/**
 * Routes of the package, under `/api/plugins/tinyasr`. Each names who may call it:
 *
 * | Route                      | Who                                                  |
 * | -------------------------- | ---------------------------------------------------- |
 * | `GET /models`              | any signed-in caller who sees the plugin             |
 * | `GET /files/:name`         | the same: the engine and the models, as downloaded   |
 * | `POST /models/:language`   | a person holding `settings:write`: it fills the disk |
 * | `DELETE /models/:language` | the same: the models are shared by every account     |
 *
 * No audio comes here: recognition runs in the page.
 */
import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream';
import type { Request, Response } from 'express';
import { LANGUAGES, SERVED, type Language } from './assets.js';
import type { Models } from './models.js';
import type { Context } from './timon.js';

const WRITE = 'settings:write';

export function registerRoutes(ctx: Context, models: Models): void {
  const { identity, kit } = ctx.timon;
  const router = ctx.router();
  const LanguageParam = kit.z.enum(LANGUAGES);

  const view = (req: Request) => ({
    editable: identity.isPersonAuth(req.auth) && identity.requestHasPermission(req, WRITE),
    models: models.states(),
  });

  /** The language to write, or null once the refusal is sent. */
  function writable(req: Request, res: Response): Language | null {
    const auth = identity.requireAuth(req, res);
    if (!auth) return null;
    if (!identity.isPersonAuth(auth)) {
      identity.forbidden(req, res, { kind: 'scope', reason: 'only a person downloads or removes a speech model' });
      return null;
    }
    if (identity.rejectIfDenied(req, res, WRITE)) return null;
    const language = LanguageParam.safeParse(req.params.language);
    if (language.success) return language.data;
    res.status(404).json(kit.apiError('model_not_found', 'no model for this language'));
    return null;
  }

  router.get('/models', (req, res) => {
    if (!identity.requireAuth(req, res)) return;
    res.json(view(req));
  });

  router.post('/models/:language', (req, res) => {
    const language = writable(req, res);
    if (!language) return;
    models.add(language);
    res.status(202).json(view(req));
  });

  router.delete('/models/:language', async (req, res) => {
    const language = writable(req, res);
    if (!language) return;
    try {
      await models.remove(language);
      res.json(view(req));
    } catch {
      res.status(500).json(kit.apiError('model_not_removed', 'the model could not be deleted'));
    }
  });

  router.get('/files/:name', (req, res) => {
    if (!identity.requireAuth(req, res)) return;
    const { name } = req.params;
    const asset = Object.hasOwn(SERVED, name) ? SERVED[name] : undefined;
    const path = asset && models.fileOf(asset);
    if (!asset || !path) {
      res.status(404).json(kit.apiError('file_not_found', 'this file is not downloaded'));
      return;
    }
    res.setHeader('content-type', 'application/octet-stream');
    res.setHeader('content-length', asset.bytes);
    res.setHeader('x-content-type-options', 'nosniff');
    // A read that fails or a page that leaves closes the answer: the page sees it cut short.
    pipeline(createReadStream(path), res, () => {});
  });
}
