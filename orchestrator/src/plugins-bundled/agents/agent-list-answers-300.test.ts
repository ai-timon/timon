/**
 * The agent lists of 300 agents answer exactly what they answered before their
 * reads were made cheaper (fixture: `tests/helpers/agent-list-answers.ts`).
 * A file of its own: on Windows it takes half a file's time budget.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { listAnswers } = await import('../../../tests/helpers/agent-list-answers.js');

test('the agent list answers stay the same for 300 agents, flat, star and chain', async () => {
  assert.deepEqual(await listAnswers(300), {
    'flat-300 listAgents': '2c475b1156628515ffd6670ccdbe7c841fb9092e08bd0ce2dc38c6eeb5388dec',
    'flat-300 main': '95cda8997bf3c915ab0fa5107fe17951be6c8be82ca71e8b530b51731875a2df',
    'flat-300 GET /api/agents': 'f1dd74438d1b6c543683c0326bba0f75fbcd7d742042c7f0e33aacc985914ffb',
    'flat-300 GET /api/agents without agents:read': '49839546eb484f749491b008b59d794661eb04c3d4c94df0536169959420d9e7',
    'flat-300 effectiveOrchestration': '6e7cbc82882274b06ad705873ab8683d094336ef1ccdcddf61c5cc750a53ad76',
    'flat-300 subtrees': 'b62f9ff771abc10f8e721ea200111a6211de5af41804e4006b82dfdfc00ddd31',
    'flat-300 GET /api/agents/:name': '0d76b32f56911ce5d821421fe76adb03ec71591be52df275dd777d9f5911f7f1',
    'flat-300 provider agent counts': 'c43be4b80c643b0db203fe10cd0d67f42169abdbeb330132b580e1f1b8cd6b0a',
    'star-300 listAgents': '92b7cf2d3cb227601da95492716441bcdeca507d2fd3e4455b8e69e2137262e3',
    'star-300 main': '74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b',
    'star-300 GET /api/agents': '2683841a27620e38cf992c9a3a642a129b3338d46b0e4db60e89a5116cff1567',
    'star-300 GET /api/agents without agents:read': 'ca7cff3dee0d9efa9673465f3dd6c1306f3858931df7d91400c5182fcadee37a',
    'star-300 effectiveOrchestration': '96c142fe33ddae7095d64a80ca93009b372e38a17d390c22924f3262fb2e85d2',
    'star-300 subtrees': '148c96eea20e4edccfd2403fa93e14a6c4bf57aac43dddf677b85bd0588cd6c9',
    'star-300 GET /api/agents/:name': '96baf59df7c23d636fcc1a9f67cd1e47ccc063c734b7592b88c81ef7225b0031',
    'star-300 provider agent counts': 'c43be4b80c643b0db203fe10cd0d67f42169abdbeb330132b580e1f1b8cd6b0a',
    'chain-300 listAgents': '71c8b7d8c00a82b6744fc4ea2bbb2e17b8bd81592f7266dc66d4f782d2794a07',
    'chain-300 main': 'b3ab4dc2c18a7286760593bff42ab5e80872ab91b8049d6e744f385d05047e4a',
    'chain-300 GET /api/agents': 'f4c32140f871003696f2d9ffef565118a3298744d08914d0b6a2a70c9568a661',
    'chain-300 GET /api/agents without agents:read': '2f45e421dfec97b93bb7f78ca608497a7cf582cc793f505040606b2b302975c3',
    'chain-300 effectiveOrchestration': 'a60d4a40f56eaf79fa0302c0af408caa9ccc9aa26d8113aca96cd66571d50bd4',
    'chain-300 subtrees': '781e4eaaabd52d5414f7a5b3827785bfe448784ace4ee3d6cb8e3302e34c79a5',
    'chain-300 GET /api/agents/:name': '0648027a9b4435e85f8a9969ac47998ee41ca8cfa6d0298cafa1fcc61be3656a',
    'chain-300 provider agent counts': 'c43be4b80c643b0db203fe10cd0d67f42169abdbeb330132b580e1f1b8cd6b0a',
  });
});
