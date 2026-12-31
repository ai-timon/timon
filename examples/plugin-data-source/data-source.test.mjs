import assert from 'node:assert/strict'
import test from 'node:test'
import { apply } from './lib/index.js'

const ANSWER = { items: [{ snippet: { title: 'Acme Workshop' }, statistics: { viewCount: '1200', videoCount: '8', subscriberCount: '40', hiddenSubscriberCount: false } }] }

/** Runs the plugin against a made-up service, and gives back its one source. */
function load({ settings = { channel: 'UC123', apiKey: 'k-123' }, answer = () => Response.json(ANSWER) } = {}) {
  const calls = []
  let source
  apply({
    settings: { get: (key) => settings[key] },
    fetch: async (url, init) => { calls.push({ url: String(url), init }); return answer() },
    dataSources: { register: (definition) => { source = definition; return { changed() {}, dispose() {} } } },
  })
  const read = () => source.read({ ownerUserId: 'alice', signal: new AbortController().signal })
  return { calls, source, read }
}

test('the value has the shape of the sample, and the key never enters the address', async () => {
  const { calls, source, read } = load()
  const value = source.schema.parse(await read())
  assert.deepEqual(value, { channel: 'Acme Workshop', views: 1200, videos: 8, subscribers: 40 })
  assert.deepEqual(Object.keys(source.schema.parse(source.sample)), Object.keys(value))
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'k-123')
  assert.ok(!calls[0].url.includes('k-123'))
})

test('hidden subscribers are unknown, not zero', async () => {
  const [item] = ANSWER.items
  const { read } = load({ answer: () => Response.json({ items: [{ ...item, statistics: { ...item.statistics, subscriberCount: '0', hiddenSubscriberCount: true } }] }) })
  assert.equal((await read()).subscribers, null)
})

test('a missing setting, a refusal and an unexpected answer all fail, and the widget keeps its last value', async () => {
  await assert.rejects(load({ settings: {} }).read(), /settings of this plugin/)
  await assert.rejects(load({ answer: () => new Response('', { status: 403 }) }).read(), /403/)
  await assert.rejects(load({ answer: () => Response.json({ items: [] }) }).read(), /no channel/)
  const { source, read } = load({ answer: () => Response.json({ items: [{ snippet: { title: 'x' }, statistics: {} }] }) })
  const partial = await read()
  assert.throws(() => source.schema.parse(partial))
})
