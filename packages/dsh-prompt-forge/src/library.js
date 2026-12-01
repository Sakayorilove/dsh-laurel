import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { BUILTIN_TEMPLATES } from './builtins.js'
import { loadStore } from './store.js'
import { normalizeTemplate } from './templates.js'
import { MAX_IMPORT_CHARS } from './protocol.js'

const libraryLimit = 100
const revisionId = (state) => state.revision ?? 'initial'
const reply = (code, detail) => ({ kind: 'error', code, detail })

function validateLibraryTemplate(input) {
  const parsed = normalizeTemplate(input)
  if ('issues' in parsed) throw new Error(parsed.issues.join('; '))
  const t = parsed.template
  if (t.slots.length > 24 || t.render.length > 8000 || (t.guide?.length ?? 0) > 8000
    || JSON.stringify(t).length > 24000 || !Number.isSafeInteger(t.version)) {
    throw new Error('Template exceeds the length, slot, or version limit.')
  }
  return t
}

function libraryBindingPattern(raw) {
  const value = typeof raw === 'string' ? raw.trim().replace(/\\/g, '/').replace(/\/+$/, '') : ''
  if (!/^(?:[A-Za-z]:\/|\/)/.test(value) || value.length > 480
    || value.split('/').some((segment) => ['.', '..'].includes(segment) || /[?[\]]/.test(segment)
      || (segment.includes('*') && segment !== '*' && segment !== '**'))) {
    throw new Error('Enter an absolute path. Wildcards must occupy an entire segment (* or **).')
  }
  return value
}

function validateLibraryBinding(raw, templates) {
  const id = libraryBindingPattern(raw?.id)
  if (!templates.some((item) => item.id === raw.templateId)) throw new Error('Unknown template: ' + raw.templateId)
  return { id, templateId: raw.templateId }
}

function parseLibrary(data) {
  if (data?.version !== 1 || !Array.isArray(data.templates) || !Array.isArray(data.bindings)
    || data.templates.length > libraryLimit || data.bindings.length > libraryLimit) {
    throw new Error('Expected a version 1 library with at most 100 templates and 100 bindings.')
  }
  const templates = data.templates.map(validateLibraryTemplate)
  const bindings = data.bindings.map((binding) => validateLibraryBinding(binding, templates))
  if (new Set(templates.map((t) => t.id)).size !== templates.length
    || new Set(bindings.map((b) => b.id.toLowerCase())).size !== bindings.length) {
    throw new Error('Duplicate template ID or path binding.')
  }
  const state = { version: 1, templates, bindings }
  if (JSON.stringify(state, null, 2).length > MAX_IMPORT_CHARS) {
    throw new Error('The library is too large to import or export.')
  }
  return state
}

export function createLibrary(home, extras = {}) {
  const directory = path.join(home, 'prompt-forge')
  const filename = path.join(directory, 'library.json')

  function read() {
    let raw
    try {
      raw = fs.readFileSync(filename, 'utf8')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      const { templates, bindings } = loadStore(home)
      return { version: 1, templates, bindings }
    }
    const stored = JSON.parse(raw)
    if (typeof stored?.revision !== 'string') throw new Error('Missing library revision.')
    return { ...parseLibrary(stored), revision: stored.revision }
  }

  function write(state) {
    const next = { ...parseLibrary(state), revision: randomUUID() }
    fs.mkdirSync(directory, { recursive: true })
    const temporary = filename + '.' + next.revision + '.tmp'
    try {
      fs.writeFileSync(temporary, JSON.stringify(next, null, 2), { encoding: 'utf8', flag: 'wx', mode: 0o600 })
      fs.renameSync(temporary, filename)
    } finally {
      fs.rmSync(temporary, { force: true })
    }
    return next
  }

  function request(input) {
    let state
    try {
      state = read()
    } catch {
      return reply('storage', 'The template library cannot be read. Its file has been preserved.')
    }
    if (input?.op === 'list') return { kind: 'library', ...state, revision: revisionId(state) }
    if (input?.op === 'usage') {
      // Read-only and independent of the revision: the settings page asks for
      // counters while the library may be mid-edit.
      return { kind: 'usage', ...(extras.usage?.() ?? {}) }
    }
    if (input?.op === 'export') {
      const { revision, ...portable } = state
      return { kind: 'export', text: JSON.stringify(portable, null, 2) }
    }
    if (input?.revision !== revisionId(state)) return reply('conflict', 'The library changed. Reload before saving.')
    let next = state
    try {
      switch (input?.op) {
        case 'save': {
          const template = validateLibraryTemplate(input.template)
          const previous = state.templates.find((t) => t.id === template.id)
          if ((previous?.version ?? null) !== input.expectedVersion) {
            return reply('conflict', 'The template changed, or this ID is already taken.')
          }
          const saved = { ...template, version: (previous?.version ?? 0) + 1 }
          next = { ...state, templates: previous
            ? state.templates.map((t) => t.id === saved.id ? saved : t) : [...state.templates, saved] }
          break
        }
        case 'delete': {
          const previous = state.templates.find((t) => t.id === input.id)
          if (!previous || previous.version !== input.expectedVersion) {
            return reply('conflict', 'The template changed or was already deleted.')
          }
          next = { ...state, templates: state.templates.filter((t) => t.id !== input.id),
            bindings: state.bindings.filter((b) => b.templateId !== input.id) }
          break
        }
        case 'bind':
        case 'unbind': {
          const id = libraryBindingPattern(input.path)
          const bindings = state.bindings.filter((b) => b.id.toLowerCase() !== id.toLowerCase())
          if (input.op === 'bind') bindings.push(validateLibraryBinding({ id, templateId: input.templateId }, state.templates))
          next = { ...state, bindings }
          break
        }
        case 'restoreBuiltins': {
          const overwrite = input.overwrite === true
          const existing = new Map(state.templates.map((t) => [t.id, t]))
          for (const builtin of BUILTIN_TEMPLATES) {
            if (!existing.has(builtin.id)) existing.set(builtin.id, { ...builtin })
            else if (overwrite) {
              const prev = existing.get(builtin.id)
              existing.set(builtin.id, { ...builtin, version: Math.max(builtin.version, prev.version) + 1 })
            }
          }
          next = { ...state, templates: [...existing.values()] }
          break
        }
        case 'import': {
          if (typeof input.text !== 'string' || input.text.length > MAX_IMPORT_CHARS) throw new Error('Import file is too large.')
          const incoming = parseLibrary(JSON.parse(input.text))
          const known = new Set(state.templates.map((t) => t.id))
          const bound = new Set(state.bindings.map((b) => b.id.toLowerCase()))
          if (incoming.templates.some((t) => known.has(t.id)) || incoming.bindings.some((b) => bound.has(b.id.toLowerCase()))) {
            if (input.mode !== 'replace') return reply('conflict', 'Import contains existing IDs or paths. Choose Replace explicitly.')
          }
          next = input.mode === 'replace' ? incoming : { ...state,
            templates: [...state.templates, ...incoming.templates], bindings: [...state.bindings, ...incoming.bindings] }
          break
        }
        default:
          return reply('invalid', 'Unknown library operation.')
      }
      next = parseLibrary(next)
    } catch (error) {
      return reply('invalid', error.message)
    }
    try {
      return { kind: 'library', ...write(next) }
    } catch {
      return reply('storage', 'Could not save the library. Try again.')
    }
  }

  return { read, request }
}
