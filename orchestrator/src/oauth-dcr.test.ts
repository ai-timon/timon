/**
 * Dynamic client registration agrees with the authorization server on how the
 * client authenticates at the token endpoint: the advertised methods are read,
 * one is chosen and registered, the server's answer wins, and the code exchange
 * and the refresh then authenticate that way, and only that way.
 */
import './test-home.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  discoverOAuth, dynamicRegister, exchangeCodeWithIdToken, refreshTokens, selectTokenEndpointAuthMethod,
  type OAuthClient,
} from './oauth.js';

const REDIRECT = 'http://localhost:3001/api/mcp/oauth/callback';
const SECRET = 'not-confidential';

/** What the authorization server advertises and answers; each test sets it. */
let advertised: unknown;
let registration: Record<string, unknown> = {};
const registered: Record<string, unknown>[] = [];
const tokenRequests: { headers: IncomingHttpHeaders; body: URLSearchParams }[] = [];

const publisher = createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => chunks.push(chunk));
  req.on('end', () => {
    const text = Buffer.concat(chunks).toString('utf8');
    const json = (status: number, body: unknown): void => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.url === '/.well-known/oauth-authorization-server') {
      json(200, {
        authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`,
        registration_endpoint: `${issuer}/register`,
        ...(advertised === undefined ? {} : { token_endpoint_auth_methods_supported: advertised }),
      });
    } else if (req.url === '/register') {
      registered.push(JSON.parse(text) as Record<string, unknown>);
      json(201, { client_id: 'dynamic', ...registration });
    } else if (req.url === '/token') {
      tokenRequests.push({ headers: req.headers, body: new URLSearchParams(text) });
      json(200, { access_token: 'at', token_type: 'Bearer', refresh_token: 'rt', expires_in: 3600 });
    } else {
      json(404, {});
    }
  });
});
publisher.listen(0, '127.0.0.1');
await once(publisher, 'listening');
const issuer = `http://127.0.0.1:${(publisher.address() as AddressInfo).port}`;
const metadata = {
  authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`, registration_endpoint: `${issuer}/register`,
};
test.after(() => {
  publisher.closeAllConnections();
  publisher.close();
});

/** Discovers and registers against a server that advertises `methods` and answers `answer`. */
async function register(methods: unknown, answer: Record<string, unknown> = {}): Promise<{ asked: unknown; client: OAuthClient }> {
  advertised = methods;
  registration = answer;
  registered.length = 0;
  const client = await dynamicRegister(await discoverOAuth(`${issuer}/mcp`), REDIRECT);
  assert.equal(registered.length, 1);
  return { asked: registered[0]!.token_endpoint_auth_method, client };
}

/** Runs a code exchange, then a refresh, and returns both token requests. */
async function tokenCalls(client: OAuthClient): Promise<typeof tokenRequests> {
  tokenRequests.length = 0;
  await exchangeCodeWithIdToken(metadata, client, REDIRECT, 'the-code', 'the-verifier');
  await refreshTokens(metadata, client, 'the-refresh-token');
  assert.deepEqual(tokenRequests.map((r) => r.body.get('grant_type')), ['authorization_code', 'refresh_token']);
  assert.equal(tokenRequests[0]!.body.get('code'), 'the-code');
  assert.equal(tokenRequests[0]!.body.get('code_verifier'), 'the-verifier');
  assert.equal(tokenRequests[0]!.body.get('redirect_uri'), REDIRECT);
  assert.equal(tokenRequests[1]!.body.get('refresh_token'), 'the-refresh-token');
  return [...tokenRequests];
}

test('discovery reads the advertised token endpoint authentication methods', async () => {
  advertised = ['client_secret_basic', 7, null, 'client_secret_post'];
  assert.deepEqual(
    (await discoverOAuth(`${issuer}/mcp`)).token_endpoint_auth_methods_supported,
    ['client_secret_basic', 'client_secret_post'],
    'only the strings are kept',
  );
  for (const value of [undefined, 'client_secret_basic']) {
    advertised = value;
    assert.equal((await discoverOAuth(`${issuer}/mcp`)).token_endpoint_auth_methods_supported, undefined);
  }
});

test('the method is chosen among those advertised, a public client first', () => {
  assert.equal(selectTokenEndpointAuthMethod(), 'none');
  assert.equal(selectTokenEndpointAuthMethod([]), 'none');
  assert.equal(selectTokenEndpointAuthMethod(['client_secret_basic', 'client_secret_post', 'none']), 'none');
  assert.equal(selectTokenEndpointAuthMethod(['client_secret_basic', 'client_secret_post']), 'client_secret_post');
  assert.equal(selectTokenEndpointAuthMethod(['private_key_jwt', 'client_secret_basic']), 'client_secret_basic');
  assert.throws(() => selectTokenEndpointAuthMethod(['private_key_jwt']), /no compatible token endpoint authentication method/);
});

test('a server that advertises nothing, or a public client, still gets a public registration', async () => {
  for (const methods of [undefined, [], ['client_secret_post', 'none']]) {
    const { asked, client } = await register(methods);
    assert.equal(asked, 'none');
    assert.equal(client.token_endpoint_auth_method, 'none');
    assert.equal(client.client_secret, undefined);
  }
});

test('a server that refuses public clients gets a confidential registration', async () => {
  // What Figma advertises.
  const post = await register(['client_secret_basic', 'client_secret_post'], { client_secret: SECRET });
  assert.equal(post.asked, 'client_secret_post');
  assert.deepEqual(post.client, { client_id: 'dynamic', client_secret: SECRET, token_endpoint_auth_method: 'client_secret_post' });

  const basic = await register(['client_secret_basic'], { client_secret: SECRET });
  assert.equal(basic.asked, 'client_secret_basic');
  assert.equal(basic.client.token_endpoint_auth_method, 'client_secret_basic');
});

test('the method the server registered wins over the one asked for', async () => {
  const { asked, client } = await register(
    ['client_secret_basic', 'client_secret_post'],
    { client_secret: SECRET, token_endpoint_auth_method: 'client_secret_basic' },
  );
  assert.equal(asked, 'client_secret_post');
  assert.equal(client.token_endpoint_auth_method, 'client_secret_basic');
});

test('a secret issued to a public registration that names no method still reaches the token endpoint', async () => {
  const { asked, client } = await register(undefined, { client_secret: SECRET });
  assert.equal(asked, 'none');
  assert.equal(client.token_endpoint_auth_method, undefined);
  for (const { body } of await tokenCalls(client)) assert.equal(body.get('client_secret'), SECRET);
});

test('a server with no compatible method is refused before any registration', async () => {
  advertised = ['private_key_jwt'];
  registered.length = 0;
  const discovered = await discoverOAuth(`${issuer}/mcp`);
  await assert.rejects(dynamicRegister(discovered, REDIRECT), /no compatible token endpoint authentication method/);
  assert.equal(registered.length, 0);
});

test('client_secret_basic: form-encoded credentials in the header, none in the body', async () => {
  const calls = await tokenCalls({
    client_id: 'id:with+some /%', client_secret: 's:e+c r/e%t', token_endpoint_auth_method: 'client_secret_basic',
  });
  for (const { headers, body } of calls) {
    const [scheme, encoded] = (headers.authorization ?? '').split(' ');
    assert.equal(scheme, 'Basic');
    assert.equal(Buffer.from(encoded!, 'base64').toString('utf8'), 'id%3Awith%2Bsome+%2F%25:s%3Ae%2Bc+r%2Fe%25t');
    assert.equal(body.has('client_id'), false);
    assert.equal(body.has('client_secret'), false);
  }
});

test('client_secret_post, and a client with no recorded method: the credentials go in the body', async () => {
  for (const method of ['client_secret_post', undefined]) {
    const client: OAuthClient = { client_id: 'c', client_secret: SECRET, ...(method ? { token_endpoint_auth_method: method } : {}) };
    for (const { headers, body } of await tokenCalls(client)) {
      assert.equal(headers.authorization, undefined);
      assert.equal(body.get('client_id'), 'c');
      assert.equal(body.get('client_secret'), SECRET);
    }
  }
});

test('a public client sends its id alone, whatever else the server issued', async () => {
  const clients: OAuthClient[] = [
    { client_id: 'c' },
    { client_id: 'c', token_endpoint_auth_method: 'none' },
    { client_id: 'c', client_secret: SECRET, token_endpoint_auth_method: 'none' },
  ];
  for (const client of clients) {
    for (const { headers, body } of await tokenCalls(client)) {
      assert.equal(headers.authorization, undefined);
      assert.equal(body.get('client_id'), 'c');
      assert.equal(body.has('client_secret'), false);
    }
  }
});
