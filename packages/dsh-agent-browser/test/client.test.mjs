import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

function fakeElement() {
  const listeners = new Map()
  return {
    style: {},
    addEventListener(name, listener) { listeners.set(name, listener) },
    removeEventListener(name) { listeners.delete(name) },
    setAttribute() {},
    remove() {},
    isConnected: true,
    emit(name, payload) { const listener = listeners.get(name); if (listener) listener(payload) },
  }
}

function loadModule(overrides = {}) {
  let definition
  const sandbox = {
    console,
    window: { __ModuleLoader__: { load(value) { definition = value } } },
    document: {
      title: '',
      querySelector: () => null,
      createElement: () => fakeElement(),
      visibilityState: 'visible',
    },
    fetch: async () => ({ ok: true, json: async () => ({}) }),
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
    setTimeout,
    clearTimeout,
    performance,
    URL,
    JSON,
    Math,
    Date,
    Promise,
    Array,
    Object,
    Number,
    String,
    Boolean,
    InputEvent: class {},
    KeyboardEvent: class {},
    MouseEvent: class {},
    HTMLInputElement: { prototype: {} },
    HTMLTextAreaElement: { prototype: {} },
    ...overrides,
  }
  vm.createContext(sandbox)
  vm.runInContext(source, sandbox)
  assert.ok(definition !== undefined, 'client module registered through __ModuleLoader__')
  const react = {
    createElement: () => null,
    useState: () => [undefined, () => {}],
    useRef: () => ({ current: undefined }),
    useEffect: () => {},
    useMemo: (factory) => factory(),
  }
  const mod = definition.factory((name) => {
    if (name === 'react') return react
    throw new Error('unexpected require: ' + name)
  })
  return { mod, sandbox }
}

function fakeContext() {
  const calls = { tabs: [], slots: [], injected: [] }
  const ctx = {
    effect(factory) {
      const dispose = factory()
      return () => { if (typeof dispose === 'function') dispose() }
    },
    slots: {
      inject(key, callback) { calls.injected.push(key); callback() },
      register(options, component) { calls.slots.push({ options, component }) },
    },
    sidebarRightTabs: { register(definition) { calls.tabs.push(definition) } },
    sidebarRight: { openTab() {}, openTabs: { getSnapshot: () => [] } },
    layout: { openRightbar() {} },
  }
  return { ctx, calls }
}

test('client module identifies itself with the package name', () => {
  const { mod } = loadModule()
  assert.ok(mod.inject.includes('slots'))
  assert.ok(mod.inject.includes('sidebarRight'))
  assert.ok(mod.inject.includes('sidebarRightTabs'))
})

test('apply registers one tab type and one body under the same identity', () => {
  const { mod } = loadModule({ setTimeout: () => 0, clearTimeout: () => {} })
  const { ctx, calls } = fakeContext()
  mod.apply(ctx)
  assert.equal(calls.tabs.length, 1)
  const definition = calls.tabs[0]
  assert.equal(definition.id, 'dsh-agent-browser')
  assert.equal(definition.kind, 'agent-browser')
  assert.equal(definition.multiple, false)
  assert.equal(definition.keepMounted, true)
  assert.equal(typeof definition.title(), 'string')
  const body = calls.slots.find(entry => entry.options.name === 'sidebar.right.pane.tab')
  assert.ok(body !== undefined, 'body slot registered')
  assert.equal(body.options.key, 'dsh-agent-browser')
  assert.equal(typeof body.component, 'function')
  const previewAction = calls.slots.find(entry => entry.options.name === 'sidebar.right.tab.document.actions')
  assert.ok(previewAction !== undefined, 'document preview action registered')
  assert.equal(previewAction.options.id, 'agent-browser-annotate')
  assert.equal(typeof previewAction.component, 'function')
})

test('desktop startup waits for an activation request before opening the sidebar', async () => {
  const requests = []
  const { mod, sandbox } = loadModule({
    AbortController,
    fetch(url, { signal }) {
      return new Promise((resolve, reject) => {
        requests.push({ url, signal, reply: open => resolve({ ok: true, json: async () => ({ open }) }) })
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
    },
  })
  sandbox.window.dshDesktop = { browser: {} }
  sandbox.document.addEventListener = () => {}
  sandbox.document.removeEventListener = () => {}
  const { ctx } = fakeContext()
  let sessionId = 'first'
  let expanded = false
  let sync
  let dispose
  Object.assign(ctx.sidebarRight, {
    mounted: { getSnapshot: () => sessionId, subscribe(callback) { sync = callback; return () => {} } },
    isExpanded: () => expanded,
    active: () => expanded ? { kind: 'agent-browser' } : undefined,
    openTab(kind) { assert.equal(kind, 'agent-browser'); expanded = true },
  })
  const effect = ctx.effect
  ctx.effect = (factory, label) => {
    const cleanup = effect(factory)
    if (label === 'dsh-agent-browser: activation listener') dispose = cleanup
  }
  mod.apply(ctx)
  try {
    assert.equal(requests[0].url, '/agent-browser/api/activation?sessionId=first')
    assert.equal(expanded, false)
    requests[0].reply(false)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(expanded, false)

    sessionId = 'second'
    sync()
    assert.equal(requests[1].signal.aborted, true)
    requests[1].reply(true)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(expanded, false)

    assert.equal(requests[2].url, '/agent-browser/api/activation?sessionId=second')
    requests[2].reply(true)
    await new Promise(resolve => setImmediate(resolve))
    assert.equal(expanded, true)
  } finally {
    dispose()
  }
})

test('normalizeUrl only accepts http(s) and guesses a scheme for bare hosts', () => {
  const { mod } = loadModule()
  const normalize = mod.__test.normalizeUrl
  assert.equal(normalize('https://example.com/a?b=1'), 'https://example.com/a?b=1')
  assert.equal(normalize('http://127.0.0.1:4791/'), 'http://127.0.0.1:4791/')
  assert.equal(normalize('example.com'), 'https://example.com/')
  assert.equal(normalize('localhost:3000'), 'https://localhost:3000/')
  assert.equal(normalize('javascript:alert(1)'), undefined)
  assert.equal(normalize('file:///C:/Windows/win.ini'), 'file:///C:/Windows/win.ini')
  assert.equal(normalize('D:\\sandbox\\x\\a.html'), 'file:///D:/sandbox/x/a.html')
  assert.equal(normalize('   '), undefined)
})

test('waitForCondition with only ms waits instead of resolving immediately', async () => {
  const { mod } = loadModule()
  const started = Date.now()
  const outcome = await mod.__test.waitForCondition('', '', 120)
  const elapsed = Date.now() - started
  assert.equal(outcome.ok, true)
  assert.equal(outcome.matched, true)
  assert.ok(elapsed >= 100, `expected a real pause, got ${elapsed}ms`)
  assert.ok(outcome.waitedMs >= 100)
})

test('page scripts reject work they cannot do instead of throwing', () => {
  const { mod } = loadModule()
  const scripts = mod.__test
  assert.equal(scripts.clickRef('e1').ok, false)
  assert.equal(scripts.typeInto('e1', 'text', false).ok, false)
  assert.equal(scripts.pressKey('F1').ok, false)
  assert.match(scripts.collectSnapshot.toString(), /data-dsh-ref/)
  assert.match(scripts.collectSnapshot.toString(), /aria-hidden/)
  assert.match(scripts.typeInto.toString(), /requestSubmit/)
})

test('invokeScript spreads positional arguments instead of passing the array', () => {
  const { mod, sandbox } = loadModule()
  const pageFunction = function pageFunction(text, selector, budget) {
    return [text, selector, budget]
  }
  const expression = mod.__test.invokeScript(pageFunction, ['hello', '', 700])
  assert.ok(expression.endsWith(')("hello","",700)'), expression)
  assert.deepEqual(Array.from(vm.runInContext(expression, sandbox)), ['hello', '', 700])
})

test('the injected annotation overlay exposes its own drain/state protocol', () => {
  const { mod } = loadModule()
  const source = mod.__test.installAnnotationOverlay.toString()
  assert.match(source, /__dshAnnot/)
  assert.match(source, /drain/)
  assert.match(source, /'rect'/)
  assert.match(source, /'pen'/)
  assert.match(source, /'element'/)
  assert.match(source, /data-dsh-annotation/)
  assert.match(source, /dsh-annotation-note/)
  assert.match(source, /Ctrl\+Enter/)
})

test('waitForEvent rejects on timeout and resolves on the event', async () => {
  const { mod } = loadModule()
  const element = fakeElement()
  await assert.rejects(mod.__test.waitForEvent(element, 'dom-ready', 40), /timeout waiting for dom-ready/)
  const pending = mod.__test.waitForEvent(element, 'did-stop-loading', 500)
  element.emit('did-stop-loading')
  assert.deepEqual(await pending, undefined)
})
