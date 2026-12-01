import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const here = dirname(fileURLToPath(import.meta.url))
export const MATERIALS_MANIFEST = JSON.parse(readFileSync(join(here, 'materials-manifest.json'), 'utf8'))
export const MATERIALS_PREFIX = '/laurel-center/materials/'
export const MATERIALS_ROOT = join(here, 'client/center-v06/assets')

/** Serve the content-addressed artwork that ships with the package. */
export function createMaterialsHandler({ manifest = MATERIALS_MANIFEST, fontFile = join(here, 'assets/saira-v5.3.0.woff2') } = {}) {
  const entries = new Map(manifest.files.map(entry => [entry.name, entry]))
  const cache = new Map()
  const available = (names = [...entries.keys()]) => names.length > 0 && names.every(name => existsSync(join(MATERIALS_ROOT, name)))
  const namesFor = predicate => [...new Set(Object.entries(manifest.aliases || {}).filter(([alias]) => predicate(alias)).map(([, url]) => url.slice(MATERIALS_PREFIX.length)))].filter(name => entries.has(name))
  const featureNames = {
    centerArt: namesFor(alias => alias.startsWith('art/center-v06/')),
    stencil: namesFor(alias => alias.startsWith('art/center-v06/sidebar-stencil-')),
  }
  function payload(name) {
    const entry = entries.get(name)
    if (!entry) return null
    if (cache.has(name)) return cache.get(name)
    try {
      const body = readFileSync(join(MATERIALS_ROOT, name))
      if (createHash('sha256').update(body).digest('hex') !== name.split('.')[0]) throw new Error('material-hash-mismatch')
      const value = { body, mime: entry.mime }
      cache.set(name, value)
      return value
    } catch {}
    if (entry.mime.startsWith('image/')) {
      const width = Math.max(1, Math.min(8192, entry.width || 1)), height = Math.max(1, Math.min(8192, entry.height || 1))
      return { body: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"></svg>`), mime: 'image/svg+xml' }
    }
    if (entry.mime.startsWith('font/')) {
      try { return { body: readFileSync(fontFile), mime: 'font/woff2' } } catch {}
    }
    return null
  }
  function send(res, value, head = false, req) {
    if (!value) { res.writeHead(404, { 'cache-control': 'no-store' }); res.end(); return }
    const total = value.body.length
    const range = req && req.headers && String(req.headers.range || '').match(/^bytes=(\d*)-(\d*)$/)
    // 媒体要支持 Range：video 循环/拖动时会发 206 请求，整包 200 会让它播到结尾就断。
    if (range) {
      let start = range[1] === '' ? total - Number(range[2] || 0) : Number(range[1])
      let end = range[1] !== '' && range[2] !== '' ? Number(range[2]) : total - 1
      if (!Number.isFinite(start) || start < 0) start = 0
      if (!Number.isFinite(end) || end >= total) end = total - 1
      if (start > end) { res.writeHead(416, { 'content-range': `bytes */${total}` }); res.end(); return }
      const slice = value.body.subarray(start, end + 1)
      res.writeHead(206, { 'content-type': value.mime, 'content-length': slice.length, 'content-range': `bytes ${start}-${end}/${total}`, 'accept-ranges': 'bytes', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
      res.end(head ? undefined : slice)
      return
    }
    res.writeHead(200, { 'content-type': value.mime, 'content-length': total, 'accept-ranges': 'bytes', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
    res.end(head ? undefined : value.body)
  }
  function handler(req, res) {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return }
    const path = String(req.url).split('?')[0]
    if (path === MATERIALS_PREFIX + 'status.json') {
      const features = Object.fromEntries(Object.entries(featureNames).filter(([, names]) => names.length).map(([key, names]) => [key, available(names)]))
      const body = Buffer.from(JSON.stringify({ schema: 1, available: available(), features }))
      send(res, { body, mime: 'application/json; charset=utf-8' }, req.method === 'HEAD', req); return
    }
    const name = path.startsWith(MATERIALS_PREFIX) ? path.slice(MATERIALS_PREFIX.length) : ''
    if (!/^[a-f0-9]{64}\.[a-z0-9]+$/.test(name) || !entries.has(name)) { res.writeHead(404); res.end(); return }
    send(res, payload(name), req.method === 'HEAD', req)
  }
  function legacy(req, res) {
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); res.end(); return }
    const path = String(req.url).split('?')[0], prefix = '/laurel-center/art/'
    const name = path.startsWith(prefix) ? path.slice(prefix.length) : ''
    if (name === 'saira-v5.3.0.woff2') {
      try { send(res, { body: readFileSync(fontFile), mime: 'font/woff2' }, req.method === 'HEAD', req) } catch { send(res, null) }
      return
    }
    const target = manifest.aliases['art/' + name]
    if (typeof target !== 'string' || !target.startsWith(MATERIALS_PREFIX)) { res.writeHead(404); res.end(); return }
    send(res, payload(target.slice(MATERIALS_PREFIX.length)), req.method === 'HEAD', req)
  }
  return { handler, legacy, available, dispose: () => cache.clear() }
}
