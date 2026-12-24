/** System area `projects`: the registered projects, their folder, and which of them a caller may see. */
import { reportOf, resolveProjectCwd } from '../project-cwd.js';
import { listProjects } from '../projects.js';
import { visibleProjectSlugs } from '../users/project-access.js';

export function open() {
  return { listProjects, reportOf, resolveProjectCwd, visibleProjectSlugs };
}
