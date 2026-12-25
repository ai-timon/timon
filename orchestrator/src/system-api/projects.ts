/** System area `projects`: the registered projects, their folder, what is recorded of each, whether work already happens in a folder, and which of them a caller may see. */
import { isKnownCwd } from '../known-cwd.js';
import { projectDir } from '../paths.js';
import { reportOf, resolveProjectCwd } from '../project-cwd.js';
import { autoColorFor, listProjects, readMeta, writeMeta } from '../projects.js';
import { dbApi } from '../db.js';
import { visibleProjectSlugs } from '../users/project-access.js';

export function open() {
  return {
    autoColorFor, isKnownCwd, listProjectRows: dbApi.listProjectRows, listProjects, projectDir, readMeta, reportOf, resolveProjectCwd,
    visibleProjectSlugs, writeMeta,
  };
}
