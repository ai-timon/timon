import type { PluginContext } from '@timon-ai/sdk';
import type { NextFunction, Request, Response } from 'express';
import * as z from 'zod/mini';
import { deliveryInput, getInput, linkInput, listInput, saveInput } from './schemas.js';
import type { WorkstreamService } from './service.js';
import { WorkstreamError, type WorkstreamErrorCode } from './types.js';

const STATUS: Record<WorkstreamErrorCode, number> = {
  invalid: 400, forbidden: 403, not_found: 404, conflict: 409, not_implemented: 501,
};
const noQuery = z.strictObject({});

function parse<T extends z.ZodMiniType>(schema: T, value: unknown): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const path = issue?.path.join('.');
  throw new WorkstreamError('invalid', (path ? `${path}: ` : '') + (issue?.message ?? 'Invalid input'));
}

/**
 * Routes of the screen, under `/api/plugins/jobs`. The guard of `index.ts` runs
 * first: signed in, with access to missions and tasks.
 *
 * | Route                            | Input           | Answer               |
 * | -------------------------------- | --------------- | -------------------- |
 * | `GET /workstreams`               | `listInput`     | `WorkstreamOverview` |
 * | `GET /workstreams/:id`           | `getInput`      | `WorkstreamDetail`   |
 * | `POST /workstreams`              | `saveInput`     | `WorkstreamSaved`    |
 * | `POST /workstreams/links`        | `linkInput`     | `WorkstreamDetail`   |
 * | `POST /workstreams/:id/delivery` | `deliveryInput` | `WorkstreamDetail`   |
 *
 * `states` repeats in the query: `?states=queued&states=active`. An error is
 * `{ code, error }`: 400 `invalid`, 403 `forbidden`, 404 `not_found`,
 * 409 `conflict`, 501 `not_implemented`.
 */
export function registerWorkstreamRoutes(router: ReturnType<PluginContext['router']>, service: WorkstreamService): void {
  const answer = (handle: (req: Request) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await handle(req));
    } catch (error) {
      if (error instanceof WorkstreamError) res.status(STATUS[error.code]).json({ code: error.code, error: error.message });
      else next(error);
    }
  };

  router.get('/workstreams', answer(async req => {
    const { states, ...query } = req.query;
    return service.list(parse(listInput, states === undefined ? query : { ...query, states: [states].flat() }));
  }));
  router.get('/workstreams/:id', answer(async req => {
    parse(noQuery, req.query);
    return service.get(parse(getInput, req.params).id);
  }));
  router.post('/workstreams', answer(async req => service.save(parse(saveInput, req.body))));
  router.post('/workstreams/links', answer(async req => service.link(parse(linkInput, req.body))));
  router.post('/workstreams/:id/delivery', answer(async req =>
    service.decideDelivery(parse(getInput, req.params).id, parse(deliveryInput, req.body))));
}
