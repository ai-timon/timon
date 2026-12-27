import type { PluginContext } from '@timon-ai/sdk';
import type { WorkstreamService } from './service.js';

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
export function registerWorkstreamRoutes(router: ReturnType<PluginContext['router']>, _service: WorkstreamService): void {
  router.use('/workstreams', (_req, res) => {
    res.status(501).json({ code: 'not_implemented', error: 'Workstreams are not available yet.' });
  });
}
