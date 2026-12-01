import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Broker, writeShot } from '../lib/index.mjs'

function fakeResponse() {
  return {
    status: 0,
    body: undefined,
    headers: undefined,
    writeHead(status, headers) { this.status = status; this.headers = headers },
    end(body) { this.body = body === undefined ? undefined : String(body) },
    json() { return this.body === undefined ? undefined : JSON.parse(this.body) },
  }
}

test('a held poll receives the next command without a queue', async () => {
  const broker = new Broker()
  try {
    broker.touch('c1', [])
    const response = fakeResponse()
    broker.poll(broker.client('c1'), response)
    assert.equal(response.body, undefined, 'the poll is held')

    const pending = broker.call('c1', { kind: 'ping' }, 2_000)
    const delivered = response.json()
    assert.equal(delivered.command.kind, 'ping')
    assert.ok(delivered.command.id.startsWith('c'))

    assert.deepEqual(broker.settle('c1', { id: delivered.command.id, ok: true, value: { pong: true } }), { settled: true })
    assert.deepEqual(await pending, { ok: true, value: { pong: true }, error: undefined })
  } finally {
    broker.dispose()
  }
})

test('a command queued before the poll is answered by it', async () => {
  const broker = new Broker()
  try {
    const pending = broker.call('c2', { kind: 'snapshot' }, 2_000)
    const response = fakeResponse()
    broker.poll(broker.client('c2'), response)
    const delivered = response.json()
    assert.equal(delivered.command.kind, 'snapshot')
    broker.settle('c2', { id: delivered.command.id, ok: true, value: { text: '- a "x" [ref=e0]' } })
    const outcome = await pending
    assert.equal(outcome.ok, true)
    assert.match(outcome.value.text, /\[ref=e0\]/)
  } finally {
    broker.dispose()
  }
})

test('an unanswered command times out with a readable error', async () => {
  const broker = new Broker()
  try {
    const started = Date.now()
    const outcome = await broker.call('c3', { kind: 'click', ref: 'e1' }, 60)
    assert.equal(outcome.ok, false)
    assert.match(outcome.error, /did not answer click/)
    assert.ok(Date.now() - started >= 50)
  } finally {
    broker.dispose()
  }
})

test('settle ignores unknown ids so a stale renderer cannot resolve a new call', async () => {
  const broker = new Broker()
  try {
    assert.deepEqual(broker.settle('c4', { id: 'c999', ok: true, value: 1 }), { settled: false })
    assert.deepEqual(broker.settle('c4', null), { settled: false })
    assert.equal(broker.pending.size, 0)
  } finally {
    broker.dispose()
  }
})

test('dispose releases held polls and fails pending work', async () => {
  const broker = new Broker()
  const response = fakeResponse()
  const pending = broker.call('c5', { kind: 'screenshot' }, 5_000)
  broker.poll(broker.client('c5'), response)
  broker.dispose()
  const delivered = response.json()
  assert.equal(delivered.command.kind, 'screenshot')
  const outcome = await pending
  assert.equal(outcome.ok, false)
  assert.match(outcome.error, /unloaded/)
})

test('writeShot decodes base64 into the requested directory', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'agent-browser-shot-'))
  const file = await writeShot(directory, 'shot-test.png', Buffer.from('PNGDATA').toString('base64'))
  assert.equal(await readFile(file, 'utf8'), 'PNGDATA')
})
