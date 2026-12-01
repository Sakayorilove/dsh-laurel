import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createMaterialsHandler, MATERIALS_MANIFEST, MATERIALS_ROOT, MATERIALS_PREFIX } from '../lib/materials.js'

const bundled = name => readFileSync(join(MATERIALS_ROOT, name))
const nameOf = url => url.slice(MATERIALS_PREFIX.length)
const emblem = nameOf(MATERIALS_MANIFEST.aliases['art/center-v06/emblem.png'])
const texture = nameOf(MATERIALS_MANIFEST.aliases['art/center-v06/tex-band.jpg'])
const saira = readFileSync(new URL('../lib/assets/saira-v5.3.0.woff2', import.meta.url))

function request(handler, url, method = 'GET', headers = {}) {
  const response = { status: 0, headers: {}, body: undefined, writeHead(status, values = {}) { this.status = status; this.headers = values }, end(body) { this.body = body } }
  handler({ url, method, headers }, response)
  return response
}

test('serves the packaged artwork by content hash and answers HEAD', () => {
  const api = createMaterialsHandler()
  const res = request(api.handler, MATERIALS_PREFIX + emblem)
  assert.equal(res.status, 200)
  assert.equal(res.headers['content-type'], 'image/png')
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.deepEqual(res.body, bundled(emblem))
  const head = request(api.handler, MATERIALS_PREFIX + emblem, 'HEAD')
  assert.equal(head.status, 200)
  assert.equal(head.body, undefined)
  assert.equal(head.headers['content-length'], bundled(emblem).length)
})

test('rejects unknown names, traversal, encoded traversal and mutation verbs', () => {
  const api = createMaterialsHandler()
  for (const path of ['../secret', '%2e%2e%2fsecret', 'unknown.png', emblem + '/extra', '0'.repeat(64) + '.png'])
    assert.equal(request(api.handler, MATERIALS_PREFIX + path).status, 404)
  assert.equal(request(api.handler, MATERIALS_PREFIX + emblem, 'POST').status, 405)
  assert.equal(request(api.legacy, '/laurel-center/art/../lib/ui-preferences.js').status, 404)
})

test('answers byte ranges so the video can loop and seek', () => {
  const api = createMaterialsHandler()
  const full = bundled(texture)
  const res = request(api.handler, MATERIALS_PREFIX + texture, 'GET', { range: 'bytes=0-15' })
  assert.equal(res.status, 206)
  assert.equal(res.headers['content-range'], 'bytes 0-15/' + full.length)
  assert.deepEqual(res.body, full.subarray(0, 16))
  assert.equal(request(api.handler, MATERIALS_PREFIX + texture, 'GET', { range: 'bytes=999999999-' }).status, 416)
})

test('a missing image gets an empty placeholder of the declared size', () => {
  const name = '0'.repeat(64) + '.png'
  const api = createMaterialsHandler({ manifest: { schema: 1, files: [{ name, mime: 'image/png', width: 10, height: 8 }], aliases: {} } })
  const res = request(api.handler, MATERIALS_PREFIX + name)
  assert.equal(res.status, 200)
  assert.equal(res.headers['content-type'], 'image/svg+xml')
  assert.match(res.body.toString(), /^<svg [^>]*width="10" height="8"/)
  assert.doesNotMatch(res.body.toString(), /image href|script|foreignObject/)
})

test('a missing font falls back to the packaged Saira subset', () => {
  const name = '1'.repeat(64) + '.woff2'
  const api = createMaterialsHandler({ manifest: { schema: 1, files: [{ name, mime: 'font/woff2' }], aliases: {} } })
  const res = request(api.handler, MATERIALS_PREFIX + name)
  assert.equal(res.status, 200)
  assert.equal(res.headers['content-type'], 'font/woff2')
  assert.deepEqual(res.body, saira)
})

test('status reports availability and feature groups without listing files', () => {
  const api = createMaterialsHandler()
  const status = JSON.parse(request(api.handler, MATERIALS_PREFIX + 'status.json').body)
  assert.deepEqual(status, { schema: 1, available: true, features: { centerArt: true, stencil: true } })
  assert.doesNotMatch(JSON.stringify(status), new RegExp(emblem))
  const empty = createMaterialsHandler({ manifest: { schema: 1, files: [{ name: '2'.repeat(64) + '.png', mime: 'image/png', width: 1, height: 1 }], aliases: {} } })
  assert.equal(JSON.parse(request(empty.handler, MATERIALS_PREFIX + 'status.json').body).available, false)
})

test('legacy aliases use the same allowlist and the cache can be disposed', () => {
  const api = createMaterialsHandler()
  const res = request(api.legacy, '/laurel-center/art/center-v06/emblem.png')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, bundled(emblem))
  assert.equal(request(api.legacy, '/laurel-center/art/unknown.webp').status, 404)
  assert.equal(request(api.legacy, '/laurel-center/art/saira-v5.3.0.woff2').headers['content-type'], 'font/woff2')
  api.dispose()
  assert.deepEqual(request(api.handler, MATERIALS_PREFIX + emblem).body, bundled(emblem))
})
