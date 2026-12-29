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
    'flat-10 listAgents': '0474cebc90976d493a8e63a06206e22ea613eb33a322043bde624e02a4cdb4e4',
    'flat-10 main': '95cda8997bf3c915ab0fa5107fe17951be6c8be82ca71e8b530b51731875a2df',
    'flat-10 GET /api/agents': 'ba377c5f96990b1f2a917053f9c01d86e75cc77e008124e236523b1ea88109c9',
    'flat-10 GET /api/agents without agents:read': '1609a8ad3c617dbf995e3d10e42d13f91ff85d29c228c804900e15b0b157e24e',
    'flat-10 effectiveOrchestration': '1e3b2e55afac2b5fc5d57b79d6bc4cd367b9556b6b69bc65b9d87d49f4a946e5',
    'flat-10 subtrees': 'd55a5827d219038ceb776659e4088481408b0628c6f565881b3c57900ba2259e',
    'flat-10 GET /api/agents/:name': '03ec99435354e4cdd8a8d69115e4bd280074dc36de753c2193b6bb0df6e28f1e',
    'flat-10 provider agent counts': '45d785ed73fbbd4ce45955f3faaa8a083a4e440859f2570872c12a5c6196d533',
    'star-10 listAgents': '25d9515d059d3b033ad70541846ee4f720abb8319db62bec95e0713d714f3c76',
    'star-10 main': '74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b',
    'star-10 GET /api/agents': '5fb36aec59f3eb3c91d788d7554426d1317c35e9338e1a328cff4b3b07f71c47',
    'star-10 GET /api/agents without agents:read': '5bdbe23428f1fad7be92713067133f14fa926a615b7b17da0fccac37c83c934c',
    'star-10 effectiveOrchestration': 'b63e8df7b9045e42d0b67f9af530adb9c3760a607490ed9b60e96ff728843f04',
    'star-10 subtrees': '4e80be7a5ba2dea33b6eb418d1d2dd608a48cc618480116cc439db684ede53a5',
    'star-10 GET /api/agents/:name': '9da5fde7595eccfd9bea6161d1e3ed5f05b6fb5f1d96548cf6d6c6888e86a054',
    'star-10 provider agent counts': '45d785ed73fbbd4ce45955f3faaa8a083a4e440859f2570872c12a5c6196d533',
    'chain-10 listAgents': '6d85940fcc9c0bb3c46f78833798c95cd0fc1746ecf5934989dc5700aa96e617',
    'chain-10 main': 'b3ab4dc2c18a7286760593bff42ab5e80872ab91b8049d6e744f385d05047e4a',
    'chain-10 GET /api/agents': '4013f91711fc1cb399a2f06d304960b9da7c62895cac6c43d9ef911d9ede8a69',
    'chain-10 GET /api/agents without agents:read': '23d8d2a72907dd79f650b6bf5b2e5f78aae01c9767270cef06b6ab6330a54cae',
    'chain-10 effectiveOrchestration': '06cb4a41f9ed9a3d76b03600f122b2008bfda0749a50fbf9a537ed1f7ca8d960',
    'chain-10 subtrees': '52aa8620577e7cf3f1348f57f582683da3f0d694d5129ec2b21760cdb1fafb0d',
    'chain-10 GET /api/agents/:name': 'd4730fdf27fd9676f07a1e56c5bf89e1d80a091a90257a4f4fce31de5b898f5e',
    'chain-10 provider agent counts': '45d785ed73fbbd4ce45955f3faaa8a083a4e440859f2570872c12a5c6196d533',
    'flat-100 listAgents': 'b68b4beef00016210f4816aaf0c957538360070ed9c8df4ae8e69e528e78f992',
    'flat-100 main': '95cda8997bf3c915ab0fa5107fe17951be6c8be82ca71e8b530b51731875a2df',
    'flat-100 GET /api/agents': '76d55329a6a89cfb2b7788564e1c6d4d21b9181de6dac6a8da41dc8ba9df27cd',
    'flat-100 GET /api/agents without agents:read': '18e5933bae0f0779beb0702b2673db08177a9b9c7e9e77bce6d17b7c0b18d3ae',
    'flat-100 effectiveOrchestration': '6d2ce7bb7f6ab94243b8c206b81f3088df73c6101a2966940b39646c593b43b6',
    'flat-100 subtrees': 'f4b7058ac0b09042a9d2833dc5c88c360278bb6222b0b4fb15a79ad0ca4f115e',
    'flat-100 GET /api/agents/:name': '34a77244f1b413f4b789d6b4ffe4aaf630102aeacd139ec7d2d2122a6a4db821',
    'flat-100 provider agent counts': '63eb56da2a62db6f0288c43db23c2cea475eafa8903e124a5649e21d7dccb556',
    'star-100 listAgents': '19042e4a1fb77cbbe8b774b353d10abc2f5fc61591d4cb764642a05f9e3c3764',
    'star-100 main': '74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b',
    'star-100 GET /api/agents': 'ef09b3f38f8e44cd51519d370fd72677951a5a7e2a60a1900548153e85ad142e',
    'star-100 GET /api/agents without agents:read': 'dd53aab8ad07708ed06b38b816244c2d94d19585b36c558bc98b257ba989ddd1',
    'star-100 effectiveOrchestration': 'b6777758ac0a412242daa9a594f3d52fbd994b714157c07f2a6b85fe43875985',
    'star-100 subtrees': '3bcc34b33b906d681d62ee189107c915f34d41dc6349259469b2cc98fa798a34',
    'star-100 GET /api/agents/:name': '08600c80caf20fc6b50b7b25cfac85c45557e61543567985a0a2b311f98b48a6',
    'star-100 provider agent counts': '63eb56da2a62db6f0288c43db23c2cea475eafa8903e124a5649e21d7dccb556',
    'chain-100 listAgents': 'c0ef4ab9a5d3a28d0939b3cefe4c7711313c2458bd0aedde85a0cfa9a153bc4c',
    'chain-100 main': 'b3ab4dc2c18a7286760593bff42ab5e80872ab91b8049d6e744f385d05047e4a',
    'chain-100 GET /api/agents': 'bb54f42fcac4e8bd12c3875f9c6ff5d0c00790b0c6aa7d98f5ddcb8fa8048cae',
    'chain-100 GET /api/agents without agents:read': 'b6051f20801d3c1b54688dee6cef3bd10fb4da042c505db179e70eb6ab063f7e',
    'chain-100 effectiveOrchestration': 'e27c5256962934f201c42aa89e97f41cab59e7122a3fae23ff7244ff4edf82be',
    'chain-100 subtrees': '4825d6ec6a7ae5b32c8187fc34a3cb6de9ffa6b29d5bd3ea25a9870e629ba93c',
    'chain-100 GET /api/agents/:name': '7c623b88b493102d6c83f55a08866e83b2cb19d7962667be9db5339cbc768b55',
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
