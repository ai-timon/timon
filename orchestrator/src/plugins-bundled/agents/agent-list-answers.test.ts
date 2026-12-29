/**
 * The agent lists of 10 and 100 agents and the activity strip answer exactly
 * what they answered before their reads were made cheaper (fixture:
 * `tests/helpers/agent-list-answers.ts`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { activeAnswers, listAnswers } = await import('../../../tests/helpers/agent-list-answers.js');

test('the agent list answers stay the same for 10 and 100 agents, flat, star and chain', async () => {
  assert.deepEqual({ ...await listAnswers(10), ...await listAnswers(100) }, {
    'flat-10 listAgents': 'b4794a7e3a135fccfa46881248c6788d299c2ee8f53d206e24acb0e33888a142',
    'flat-10 main': '95cda8997bf3c915ab0fa5107fe17951be6c8be82ca71e8b530b51731875a2df',
    'flat-10 GET /api/agents': 'e99d4d58cc6b82c19e8b338f636ba8aa46e30ecacf1c533174391b8a4699b0d8',
    'flat-10 GET /api/agents without agents:read': '1609a8ad3c617dbf995e3d10e42d13f91ff85d29c228c804900e15b0b157e24e',
    'flat-10 effectiveOrchestration': '1e3b2e55afac2b5fc5d57b79d6bc4cd367b9556b6b69bc65b9d87d49f4a946e5',
    'flat-10 subtrees': 'd55a5827d219038ceb776659e4088481408b0628c6f565881b3c57900ba2259e',
    'flat-10 GET /api/agents/:name': '4ea2b2f34553659546074b657e6eeb07adad3fea06341567cc95f65fbe77202f',
    'flat-10 provider agent counts': '45d785ed73fbbd4ce45955f3faaa8a083a4e440859f2570872c12a5c6196d533',
    'star-10 listAgents': '54dce1d9f8da0c92dad4fcf8b2005364bcc8868d130ce9fef7d2bb2d1704fe4f',
    'star-10 main': '74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b',
    'star-10 GET /api/agents': '3ff6c9060ac2719371a5dd706d991ff92e57ca1cddcc6546eb74926efd5931b7',
    'star-10 GET /api/agents without agents:read': '5bdbe23428f1fad7be92713067133f14fa926a615b7b17da0fccac37c83c934c',
    'star-10 effectiveOrchestration': 'b63e8df7b9045e42d0b67f9af530adb9c3760a607490ed9b60e96ff728843f04',
    'star-10 subtrees': '4e80be7a5ba2dea33b6eb418d1d2dd608a48cc618480116cc439db684ede53a5',
    'star-10 GET /api/agents/:name': '717132cfb1e752e33512ae9c9a299389cb5c3ccd100a8c32387358605ee03517',
    'star-10 provider agent counts': '45d785ed73fbbd4ce45955f3faaa8a083a4e440859f2570872c12a5c6196d533',
    'chain-10 listAgents': 'f5627f78b6dbd650349b29ad3fbe934ff3df452595eba789746247938a5f04c6',
    'chain-10 main': 'b3ab4dc2c18a7286760593bff42ab5e80872ab91b8049d6e744f385d05047e4a',
    'chain-10 GET /api/agents': '99ef7c3d44832349e71be69b639c781ddd5836f5cba4970f57bfd25980a3fa8b',
    'chain-10 GET /api/agents without agents:read': '23d8d2a72907dd79f650b6bf5b2e5f78aae01c9767270cef06b6ab6330a54cae',
    'chain-10 effectiveOrchestration': '06cb4a41f9ed9a3d76b03600f122b2008bfda0749a50fbf9a537ed1f7ca8d960',
    'chain-10 subtrees': '52aa8620577e7cf3f1348f57f582683da3f0d694d5129ec2b21760cdb1fafb0d',
    'chain-10 GET /api/agents/:name': '32b58dc5a684396c6168ebffa8d7c73f5d7fba289903c63e5cb9e58eac37719b',
    'chain-10 provider agent counts': '45d785ed73fbbd4ce45955f3faaa8a083a4e440859f2570872c12a5c6196d533',
    'flat-100 listAgents': '31270dc416973ef09370add0f8b113c123a4ab8f1159ae0f13a3c7ba7013383c',
    'flat-100 main': '95cda8997bf3c915ab0fa5107fe17951be6c8be82ca71e8b530b51731875a2df',
    'flat-100 GET /api/agents': '4a1c127ca5b96c7232db17101069c6bb3b8b0132049ebc25114c2695f3244a53',
    'flat-100 GET /api/agents without agents:read': '18e5933bae0f0779beb0702b2673db08177a9b9c7e9e77bce6d17b7c0b18d3ae',
    'flat-100 effectiveOrchestration': '6d2ce7bb7f6ab94243b8c206b81f3088df73c6101a2966940b39646c593b43b6',
    'flat-100 subtrees': 'f4b7058ac0b09042a9d2833dc5c88c360278bb6222b0b4fb15a79ad0ca4f115e',
    'flat-100 GET /api/agents/:name': 'f15484db939f528bdb38264493b7c1604285c74165a3f633f4be0bc2ecc3dc6d',
    'flat-100 provider agent counts': '63eb56da2a62db6f0288c43db23c2cea475eafa8903e124a5649e21d7dccb556',
    'star-100 listAgents': 'a9e22e0ec3639a629a6acca9db8a9995421a0a4258f76eaea2a8b7b48e992022',
    'star-100 main': '74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b',
    'star-100 GET /api/agents': '6a021c53a433f6ad805c3b45a84ad8005127acd8d83bb5fbb21c806f08f46fc4',
    'star-100 GET /api/agents without agents:read': 'dd53aab8ad07708ed06b38b816244c2d94d19585b36c558bc98b257ba989ddd1',
    'star-100 effectiveOrchestration': 'b6777758ac0a412242daa9a594f3d52fbd994b714157c07f2a6b85fe43875985',
    'star-100 subtrees': '3bcc34b33b906d681d62ee189107c915f34d41dc6349259469b2cc98fa798a34',
    'star-100 GET /api/agents/:name': '5565333231956e6d3c51e774c23661861d0cbff3cfa58049960811d31febb792',
    'star-100 provider agent counts': '63eb56da2a62db6f0288c43db23c2cea475eafa8903e124a5649e21d7dccb556',
    'chain-100 listAgents': '77576c120e76d8c4b8753b9da11420aa3b86d2b45b4bf6cb5d2cdfd79baf7f67',
    'chain-100 main': 'b3ab4dc2c18a7286760593bff42ab5e80872ab91b8049d6e744f385d05047e4a',
    'chain-100 GET /api/agents': 'cfa76d07bdfd27d3123d0f391fb709f61d159e8ce60db563e34b91aef52e6817',
    'chain-100 GET /api/agents without agents:read': 'b6051f20801d3c1b54688dee6cef3bd10fb4da042c505db179e70eb6ab063f7e',
    'chain-100 effectiveOrchestration': 'e27c5256962934f201c42aa89e97f41cab59e7122a3fae23ff7244ff4edf82be',
    'chain-100 subtrees': '4825d6ec6a7ae5b32c8187fc34a3cb6de9ffa6b29d5bd3ea25a9870e629ba93c',
    'chain-100 GET /api/agents/:name': 'ee8b5381856414890130aba5baf526873f5be101aaf12ed30d6f39c3cb3a0ccf',
    'chain-100 provider agent counts': '63eb56da2a62db6f0288c43db23c2cea475eafa8903e124a5649e21d7dccb556',
  });
});

test('GET /api/agents/active answers stay the same, for the operator and for one account', async () => {
  assert.deepEqual(await activeAnswers(), {
    '20 agents, 500 missions operator': 'd96e417724e4e68b850cf0a35b30fa9553b2da6a7530c4d27e4126c9128b94e4',
    '20 agents, 500 missions alex': '1f96df5888997dc73a439086117ba94a4c69c077cb79e8755ef62ce6d92200fe',
    '20 agents, 500 missions, mixed operator': '24a587df234a9820e53857f05f0736a7040911e9152b0393d45800673da59efe',
    '20 agents, 500 missions, mixed alex': 'c6d1b94c19be713f2e7ac5289bfa4e4784bccb0670da7ce2324c524397645a89',
    '100 agents, 100 missions operator': '734f1ebf5781f1c9624066939809930d78abedef6a50065277f8dc37f5d98108',
    '100 agents, 100 missions alex': 'fdb753e16ae28a64ee6d471873217775082389585c7bfeeacf7fd546f0c12803',
    '13 agents, 180 missions, mixed operator': 'd7285cae641f61e71a3dc7c77fc7c6a711666166c3e96bdb505d597afd27f3b6',
    '13 agents, 180 missions, mixed alex': 'd51cec2985263b1fe1ba84e89d4ee03e96ab3a4033832f43d8186b8424970bf0',
  });
});
