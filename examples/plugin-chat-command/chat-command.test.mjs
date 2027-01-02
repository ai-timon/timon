import assert from 'node:assert/strict'
import test from 'node:test'
import { apply, MAX_ROUNDS } from './lib/index.js'

const ID = 'm-1'

/** Runs the plugin against a made-up Timon: `verdicts` are the judge's answers, in order. */
function load({ verdicts = [], send = async () => ({ resumed: false }) } = {}) {
  const handlers = {}
  const asked = []
  const sent = []
  let command
  apply({
    chatCommands: { register: (definition) => { command = definition; return { dispose() {} } } },
    events: { on: (kind, handler) => { handlers[kind] = handler; return () => {} } },
    models: {
      ask: async (question) => {
        asked.push(question)
        const verdict = verdicts.shift()
        if (verdict instanceof Error) throw verdict
        return { text: '', data: question.schema.parse(verdict), backend: 'b', model: 'm', skipped: [] }
      },
    },
    missions: { send: async (...args) => { sent.push(args); return send(...args) } },
  })
  const type = (args) => command.run({ missionId: ID, agent: 'a', args, newConversation: false, signal: new AbortController().signal })
  const turn = async (answer, end = {}) => {
    handlers.event({ missionId: ID, type: 'assistant', payload: { message: { content: [{ type: 'text', text: answer }] } } })
    await handlers.turn_complete({ missionId: ID, outcome: 'completed', ...end })
  }
  return { asked, sent, type, turn, state: () => type('').message }
}

test('the agent goes back to work until the judge finds the condition met', async () => {
  const { asked, sent, type, turn, state } = load({ verdicts: [{ met: false, reason: 'one test fails' }, { met: true, reason: 'all pass' }] })
  assert.equal(type('the tests pass').kind, 'send')
  await turn('I fixed it.')
  assert.equal(asked[0].missionId, ID)
  assert.deepEqual(JSON.parse(asked[0].prompt), { condition: 'the tests pass', answer: 'I fixed it.' })
  assert.match(sent[0][1], /one test fails/)
  assert.deepEqual(sent[0][2], { fallback: 'exhausted' })
  await turn('12 passed.')
  assert.match(state(), /^Met: all pass/)
  await turn('Anything else?')
  assert.equal(asked.length, 2, 'a met condition asks nothing more')
})

test('a turn stopped by a quota is left to Timon when it continues elsewhere, and ends the work when it cannot', async () => {
  const { asked, type, turn, state } = load()
  type('the tests pass')
  const quota = { backend: 'first', model: null, kind: 'rate_limit', resetsAt: 1_800_000_000_000 }
  await turn('', { quota: { ...quota, continues: true } })
  assert.match(state(), /^Working/)
  await turn('', { outcome: 'failed', quota: { ...quota, continues: false } })
  assert.match(state(), /first has no quota left.*2027-01-15/)
  assert.equal(asked.length, 0)
})

test('it gives up after its rounds, and when no backend is left', async () => {
  const many = load({ verdicts: Array.from({ length: MAX_ROUNDS + 1 }, () => ({ met: false, reason: 'no' })) })
  many.type('never')
  for (let i = 0; i <= MAX_ROUNDS; i += 1) await many.turn('Still not.')
  assert.equal(many.sent.length, MAX_ROUNDS)
  assert.match(many.state(), /^Stopped after/)
  const dry = load({ verdicts: [Object.assign(new Error('dry'), { code: 'backend_exhausted', resetsAt: null })] })
  dry.type('the tests pass')
  await dry.turn('Done.')
  assert.match(dry.state(), /no backend has any quota left/)
})

test('a message of the person and `/until stop` come first', async () => {
  const busy = load({
    verdicts: [{ met: false, reason: 'no' }, { met: true, reason: 'yes' }],
    send: async () => { throw Object.assign(new Error('busy'), { code: 'turn_in_progress' }) },
  })
  busy.type('the tests pass')
  await busy.turn('Done.')
  await busy.turn('Done again.')
  assert.match(busy.state(), /^Met/)
  const stopped = load()
  stopped.type('the tests pass')
  assert.equal(stopped.type('stop').kind, 'done')
  await stopped.turn('Done.')
  assert.equal(stopped.asked.length, 0)
})
