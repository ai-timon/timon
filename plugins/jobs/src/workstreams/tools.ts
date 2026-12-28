import * as z from 'zod/mini';
import type { Tool, ToolAnswer } from '../mcp.js';
import { getInput, linkInput, listInput, saveInput } from './schemas.js';
import type { WorkstreamService } from './service.js';
import { WorkstreamError } from './types.js';

type Description = { name: string; description: string; readOnly: boolean };

const answer = (text: string, isError = false): ToolAnswer => ({ isError, content: [{ type: 'text', text }] });

/** `run` gets the parsed input. What it returns reaches the agent as JSON text. */
function tool<S extends z.ZodMiniType>({ name, description, readOnly }: Description, input: S, run: (input: z.output<S>) => Promise<object>): Tool {
  return {
    definition: {
      name, description,
      inputSchema: z.toJSONSchema(input, { io: 'input' }),
      annotations: { readOnlyHint: readOnly },
    },
    async call(args) {
      // Zod Mini only says "Invalid input" and where. The path is enough beside
      // the schema, except for an unknown field, which has none of its own. Its
      // English messages (`z.locales`) would bundle every language, 370 KB.
      const parsed = input.safeParse(args ?? {}, {
        error: issue => issue.code === 'unrecognized_keys' ? `Unknown field: ${issue.keys.join(', ')}` : undefined,
      });
      // Answered rather than left to the protocol error: these inputs have many
      // fields, and the agent has to read which one to correct.
      if (!parsed.success) return answer(z.prettifyError(parsed.error), true);
      try {
        return answer(JSON.stringify(await run(parsed.data)));
      } catch (error) {
        if (error instanceof WorkstreamError) return answer(error.message, true);
        throw error;
      }
    },
  };
}

export function workstreamTools(service: WorkstreamService): Tool[] {
  return [
    // WorkstreamOverview
    tool({
      name: 'workstream_list',
      description: 'List the workstreams of every project in one call: progress, next step, what runs, what is blocked and what waits for a person. Also returns recent work linked to none.',
      readOnly: true,
    }, listInput, input => service.list(input)),
    // WorkstreamDetail
    tool({
      name: 'workstream_get',
      description: 'Read one workstream: its milestones, what is validated or ready to be, and its linked work.',
      readOnly: true,
    }, getInput, input => service.get(input.id)),
    // WorkstreamSaved
    tool({
      name: 'workstream_save',
      description: 'Create or change a workstream, validate a milestone with its proof, or propose the delivery. Fields left out stay as they are. Only a person confirms a delivery. A warning says when too many are active.',
      readOnly: false,
    }, saveInput, input => service.save(input)),
    // WorkstreamDetail
    tool({
      name: 'workstream_link',
      description: 'Link a task, mission, series, TO DO idea or pull request to a workstream, or unlink it.',
      readOnly: false,
    }, linkInput, input => service.link(input)),
  ];
}
