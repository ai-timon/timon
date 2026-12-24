/** System area `projects`: the registered projects, their folder, and which of them a caller may see. */
import { reportOf, resolveProjectCwd } from '../project-cwd.js';
import { dbApi } from '../db.js';
import { autoColorFor, listProjects, readMeta } from '../projects.js';
import { visibleProjectSlugs } from '../users/project-access.js';

export function open() {
  return { autoColorFor, listProjectRows: dbApi.listProjectRows, listProjects, readMeta, reportOf, resolveProjectCwd, visibleProjectSlugs };
}
