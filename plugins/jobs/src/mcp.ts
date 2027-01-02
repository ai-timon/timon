import type { PluginContext } from '@timon-ai/sdk';
import * as z from 'zod/mini';

export type ToolAnswer = { isError: boolean; content: { type: 'text'; text: string }[] };

export type Tool = {
  definition: {
    name: string;
    description: string;
    inputSchema: object;
    annotations?: { readOnlyHint?: boolean };
  };
  /**
   * `undefined` when the arguments do not fit the tool. `missionId` is the
   * calling mission's, `undefined` when no mission token made the request.
   */
  call(args: unknown, missionId?: string): Promise<ToolAnswer> | undefined;
};

// `ctx.caller()` names no id. The daemon sets `auth` from the mission's token,
// so unlike an argument of the tool, an agent cannot choose it.
const fromMission = z.object({ auth: z.object({ kind: z.literal('api-token'), missionId: z.string() }) });

const rpc = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.optional(z.union([z.string(), z.int()])),
  method: z.string(),
  params: z.optional(z.unknown()),
});
const call = z.object({ name: z.string(), arguments: z.optional(z.unknown()) });

/**
 * Stateless Streamable HTTP. No event stream or session to keep alive.
 * `instructions` only reach the agents whose CLI reads them: what an agent must
 * not miss belongs in the tool descriptions too.
 */
export function serveMcp(
  router: ReturnType<PluginContext['router']>, path: string, server: string, tools: readonly Tool[], instructions?: string,
) {
  router.post(path, async (req, res) => {
    const request = rpc.safeParse(req.body);
    const id = request.success ? request.data.id ?? null : null;
    const error = (code: number, message: string) => res.json({ jsonrpc: '2.0', id, error: { code, message } });
    const answer = (result: unknown) => res.json({ jsonrpc: '2.0', id, result });
    if (!request.success) { error(-32600, 'Invalid request'); return; }
    const { method, params } = request.data;
    if (id === null) { res.status(202).end(); return; }
    switch (method) {
      case 'initialize': {
        const version = z.object({ protocolVersion: z.string() }).safeParse(params);
        if (!version.success) { error(-32602, 'Invalid parameters'); return; }
        const supported = ['2025-11-25', '2025-06-18', '2025-03-26'];
        const protocolVersion = supported.includes(version.data.protocolVersion) ? version.data.protocolVersion : supported[0];
        answer({
          protocolVersion, capabilities: { tools: {} }, serverInfo: { name: server, version: '0.1.0' },
          ...(instructions ? { instructions } : {}),
        });
        return;
      }
      case 'ping': answer({}); return;
      case 'tools/list': answer({ tools: tools.map(tool => tool.definition) }); return;
      case 'tools/call': {
        const input = call.safeParse(params);
        const result = input.success
          ? tools.find(tool => tool.definition.name === input.data.name)?.call(input.data.arguments, fromMission.safeParse(req).data?.auth.missionId)
          : undefined;
        if (!result) { error(-32602, 'Invalid tool or arguments'); return; }
        answer(await result);
        return;
      }
      default: error(-32601, 'Method not found');
    }
  });
}
