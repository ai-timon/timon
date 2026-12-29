/**
 * MCP tool that asks the user to let an agent control their computer (CLI
 * `timon computer propose`).
 *
 * Nothing is granted from here. The level of an agent (`computer_use`) stays a
 * person's decision: `computer_use_propose` raises a card in the mission's
 * conversation, the person allows or refuses it there, and the answer comes back
 * as a message, whatever the permission mode of the mission. The daemon reads
 * the mission from the token.
 */

export const tools = [
  {
    name: 'computer_use_propose',
    title: 'Ask to allow computer use',
    description:
      'Asks the user to change what an agent may do with the computer (CLI `timon computer propose`): nothing, look at the '
      + 'whole computer, or also click and type in it. It changes nothing by itself: it shows a card in THIS '
      + 'conversation with the agent\'s level now and after, and only the user\'s click on Allow applies it, in every permission mode '
      + '(the proposal expires after 24 hours). The answer is {status: "pending"}; their decision comes back to you as a message. '
      + 'Never propose the same change twice, and ask for "read" when looking is enough. `agent` is the exact name from agent_list. '
      + 'When a computer_ call says this machine has no Timon screen, use it, or ask the user: the other computer must share its screen with this machine (Machines settings, on that computer) and be set as the agent\'s target machine (agent settings).',
    inputSchema: {
      type: 'object',
      properties: {
        agent: { type: 'string', description: 'Exact name of the agent that would get the access (agent_list).' },
        level: {
          type: 'string', enum: ['off', 'read', 'write'],
          description: '"off": no access. "read": it sees the whole computer (captures, windows, their text) and touches nothing. "write": it also uses the mouse, the keyboard and the windows, in every application, with no confirmation on the way.',
        },
        machine: { type: ['string', 'null'], description: 'The computer the agent drives: the current name (or device id) of a machine of the user\'s own account that shares its screen with this daemon, e.g. their laptop when you run on a server with no screen. null or "" = the machine the agent runs on. The card shows the target before and after.' },
        note: { type: 'string', description: 'Plain text shown on the card: why (max 300 characters).' },
      },
      required: ['agent'],
      additionalProperties: false,
    },
  },
];

export const handlers = {
  async computer_use_propose(args, { call, env }) {
    if (!env.missionId) throw new Error('computer_use_propose only works inside a mission (TIMON_MISSION_ID is not set)');
    const body = {};
    for (const key of ['agent', 'level', 'machine', 'note']) {
      if (args[key] !== undefined) body[key] = args[key];
    }
    const r = await call('POST', '/api/computer/proposals', body);
    return { id: r.id, status: r.status, message: r.message };
  },
};
