import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { mkdtemp } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { apply, Broker, writeShot } from '../lib/index.mjs'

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

    assert.deepEqual(broker.settle('other', { id: delivered.command.id, ok: true }), { settled: false })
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

test('only a browser operation wakes the matching session and waits for its panel', { timeout: 5000 }, async (t) => {
  const tools = new Map()
  const disposers = []
  let handler
  apply({
    get() {},
    effect(factory) { disposers.push(factory()) },
    tools: { register(tool) { tools.set(tool.name, tool) } },
    webServer: { register(route) { handler = route.handler } },
  })
  const listeners = new Map()
  const server = createServer((req, res) => {
    if (req.url.includes('/activation?')) listeners.get(req.url.split('=').at(-1))?.()
    void handler(req, res)
  })
  t.after(() => {
    for (const dispose of disposers.reverse()) dispose?.()
    server.closeAllConnections()
    server.close()
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${server.address().port}/agent-browser/api`
  const listen = async (sessionId) => {
    const { promise: ready, resolve } = Promise.withResolvers()
    listeners.set(sessionId, resolve)
    const response = fetch(`${url}/activation?sessionId=${sessionId}`).then(res => res.json())
    await ready
    return { response }
  }
  const post = (path, body) => fetch(`${url}/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).then(res => res.json())
  const other = await listen('other')
  const target = await listen('target')
  let openedOther = false
  void other.response.then(response => { openedOther = response.open }, () => {})

  const exec = { agent: { id: 'target' }, signal: t.signal }
  assert.equal((await tools.get('browser_status').execute({}, exec)).connected, false)
  assert.deepEqual(await tools.get('browser_tabs').execute({}, exec), { activeTabId: null, tabs: [] })

  const navigation = tools.get('browser_navigate').execute({ url: 'http://localhost/example' }, exec)
  void navigation.catch(() => {})
  assert.deepEqual(await target.response, { open: true })
  const clientId = 'panel:target:p1-test:i1'
  for (const [kind, value] of [
    ['reveal', { revealed: true }],
    ['ensureTab', { tabId: 't1' }],
    ['navigate', { tabId: 't1', url: 'http://localhost/example' }],
  ]) {
    const { command } = await post('poll', { clientId, tabs: [] })
    assert.equal(command.kind, kind)
    if (kind === 'navigate') assert.equal(command.tabId, 't1')
    await post('result', { clientId, id: command.id, ok: true, value })
  }
  assert.deepEqual(await navigation, { tabId: 't1', url: 'http://localhost/example' })
  assert.equal(openedOther, false)
})

test('writeShot decodes base64 into the requested directory', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'agent-browser-shot-'))
  const file = await writeShot(directory, 'shot-test.png', Buffer.from('PNGDATA').toString('base64'))
  assert.equal(await readFile(file, 'utf8'), 'PNGDATA')
})
