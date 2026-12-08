import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createConnection } from 'node:net'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { apply } from '../packages/dsh-agent-browser/lib/index.mjs'

test('stopping the local preview closes a browser socket with an unfinished request', { timeout: 4000 }, async (t) => {
  const tools = new Map()
  const disposers = []
  apply({
    get() {},
    effect(factory) { disposers.push(factory()) },
    tools: { register(tool) { tools.set(tool.name, tool) } },
    webServer: { register() {} },
  })
  t.after(() => {
    for (const dispose of disposers.reverse()) dispose?.()
  })

  const preview = tools.get('browser_serve_local')
  const dir = fileURLToPath(new URL('../', import.meta.url))
  const { port, url } = await preview.execute({ action: 'start', dir })
  const socket = createConnection(port, '127.0.0.1')
  t.after(() => socket.destroy())
  await once(socket, 'connect')
  const closed = new Promise(resolve => socket.once('close', resolve))
  socket.on('error', () => {})
  socket.write('GET /package.json HTTP/1.1\r\nHost: 127.0.0.1\r\n')

  const response = await fetch(new URL('package.json', url))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).name, 'laurel-center')
  const stops = await Promise.all([
    preview.execute({ action: 'stop' }),
    preview.execute({ action: 'stop' }),
  ])
  assert.deepEqual(stops, [{ running: false }, { running: false }])
  await closed
  assert.equal((await preview.execute({ action: 'status' })).running, false)
  await assert.rejects(fetch(new URL('package.json', url)))

  const [restarted, reused] = await Promise.all([
    preview.execute({ action: 'start', dir }),
    preview.execute({ action: 'start', dir }),
  ])
  assert.equal(restarted.url, reused.url, 'concurrent starts reuse the same server')
  const restartedResponse = await fetch(new URL('package.json', restarted.url))
  assert.equal((await restartedResponse.json()).name, 'laurel-center')
  await preview.execute({ action: 'stop' })
})
