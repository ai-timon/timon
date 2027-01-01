import * as z from 'zod/mini';
import type { Tool, ToolAnswer } from '../mcp.js';
import { closeInput, getInput, linkInput, listInput, saveInput } from './schemas.js';
import type { WorkstreamService } from './service.js';
import { WorkstreamError } from './types.js';

type Description = { name: string; description: string; readOnly: boolean };

const answer = (text: string, isError = false): ToolAnswer => ({ isError, content: [{ type: 'text', text }] });

/** `run` gets the parsed input. What it returns reaches the agent as JSON text. */
function tool<S extends z.ZodMiniType>(
  { name, description, readOnly }: Description, input: S, run: (input: z.output<S>, missionId: string | undefined) => Promise<object>,
): Tool {
  return {
    definition: {
      name, description,
      inputSchema: z.toJSONSchema(input, { io: 'input' }),
      annotations: { readOnlyHint: readOnly },
    },
    async call(args, missionId) {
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
        return answer(JSON.stringify(await run(parsed.data, missionId)));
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
      description: 'Create or change a workstream, validate a milestone with its proof, or propose the delivery. Fields left out stay as they are. To close one, use workstream_close. state active reopens one an agent closed; only a person changes a delivery a person confirmed.',
      readOnly: false,
    }, saveInput, input => service.save(input)),
    // WorkstreamDetail
    tool({
      name: 'workstream_close',
      description: 'Mark a workstream as delivered. Use it when the person asks you to close it (quote their words in request), or when every milestone is validated with its proof. Never close one on your own judgment otherwise. Your agent and conversation are recorded, and it can be reopened.',
      readOnly: false,
    }, closeInput, (input, missionId) => service.close(input, missionId)),
    // WorkstreamDetail
    tool({
      name: 'workstream_link',
      description: 'Link a task, mission, series, TO DO idea or pull request to a workstream, or unlink it.',
      readOnly: false,
    }, linkInput, input => service.link(input)),
  ];
}
