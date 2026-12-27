import * as z from 'zod/mini';
import type { Tool } from '../mcp.js';
import { getInput, linkInput, listInput, saveInput } from './schemas.js';
import type { WorkstreamService } from './service.js';

/** What an agent reads of each tool, and what the tool answers, as JSON text. */
const TOOLS = [
  {
    // WorkstreamOverview
    name: 'workstream_list',
    description: 'List the workstreams of every project in one call: progress, next step, what runs, what is blocked and what waits for a person. Also returns recent work linked to none.',
    input: listInput,
    readOnly: true,
  },
  {
    // WorkstreamDetail
    name: 'workstream_get',
    description: 'Read one workstream: its milestones, what is validated or ready to be, and its linked work.',
    input: getInput,
    readOnly: true,
  },
  {
    // WorkstreamSaved
    name: 'workstream_save',
    description: 'Create or change a workstream, validate a milestone with its proof, or propose the delivery. Only a person confirms a delivery. A warning says when too many are active.',
    input: saveInput,
    readOnly: false,
  },
  {
    // WorkstreamDetail
    name: 'workstream_link',
    description: 'Link a task, mission, series, TO DO idea or pull request to a workstream, or unlink it.',
    input: linkInput,
    readOnly: false,
  },
] as const;

export function workstreamTools(_service: WorkstreamService): Tool[] {
  return TOOLS.map(({ name, description, input, readOnly }) => ({
    definition: {
      name, description,
      inputSchema: z.toJSONSchema(input, { io: 'input' }),
      annotations: { readOnlyHint: readOnly },
    },
    // To come: parse with `input`, call the service, and turn a WorkstreamError
    // into an answer with `isError`, so the agent reads why.
    call: async () => ({ isError: true, content: [{ type: 'text', text: 'Workstreams are not available yet.' }] }),
  }));
}
