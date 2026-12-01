/**
 * Client-half tests.
 *
 * These run under `node --test` like the host tests, because the browser half
 * keeps its decisions in `client-logic.js` (no DOM, no React). Anything that
 * needs a real render lives in `tools/client-render-smoke.mjs` instead.
 *
 * Run: node --test packages/dsh-prompt-forge/test/client.test.js
 */

import assert from 'node:assert/strict'
import test from 'node:test'

import { chars, compilerSnapshot, sameComposerDraft } from '../src/client-logic.js'

const state = { draft: '  exact draft  \n', draftRev: 3, attachmentIds: [], phase: 'plain' }
const doc = { text: state.draft, references: [] }

test('snapshot copies text, revision, phase and attachments', () => {
  const snapshot = compilerSnapshot(state, doc)
  assert.equal(snapshot.text, '  exact draft  \n')
  assert.equal(snapshot.revision, 3)
  assert.equal(snapshot.phase, 'plain')
  assert.equal(snapshot.rich, false)
  assert.equal(snapshot.attachments, '[]')
})

test('a snapshot is null when the host does not expose a semantic draft', () => {
  assert.equal(compilerSnapshot({ phase: 'plain' }, doc), null)
  assert.equal(compilerSnapshot({ draft: 'x', draftRev: 1.5 }, doc), null)
  assert.equal(compilerSnapshot(null, doc), null)
})

test('rich drafts are flagged so a replace never drops quotes or attachments', () => {
  assert.equal(compilerSnapshot(state, { ...doc, quotes: [{ id: 'q' }] }).rich, true)
  assert.equal(compilerSnapshot(state, { ...doc, command: { name: 'x' } }).rich, true)
  assert.equal(compilerSnapshot({ ...state, attachmentIds: ['upload-1'] }, doc).rich, false)
  assert.equal(compilerSnapshot(state, { ...doc, text: 'different' }).rich, true)
  assert.equal(compilerSnapshot({ ...state, occurrences: [{}] }, doc).rich, true)
})

test('the same draft passes; any of revision, text, phase or attachments fails it', () => {
  const captured = compilerSnapshot(state, doc)
  assert.equal(sameComposerDraft(captured, compilerSnapshot(state, doc)), true)

  const changed = [
    [{ ...state, draftRev: 5 }, doc],
    [{ ...state, draft: 'retyped' }, doc],
    [{ ...state, phase: 'sending' }, doc],
    [{ ...state, attachmentIds: ['upload'] }, doc],
    [state, { ...doc, quotes: [{ id: 'q' }] }],
  ]
  for (const [nextState, nextDoc] of changed) {
    assert.equal(sameComposerDraft(captured, compilerSnapshot(nextState, nextDoc)), false)
  }
})

test('a live snapshot after an edit cannot be overwritten', () => {
  const captured = compilerSnapshot(state, doc)
  const live = compilerSnapshot({ ...state, draft: 'user kept typing', draftRev: 4 }, { text: 'user kept typing', references: [] })
  assert.equal(sameComposerDraft(captured, live), false)
})

test('null snapshots are never "same"', () => {
  assert.equal(sameComposerDraft(null, compilerSnapshot(state, doc)), false)
  assert.equal(sameComposerDraft(compilerSnapshot(state, doc), null), false)
  assert.equal(sameComposerDraft(undefined, undefined), false)
})

test('chars counts what the composer counts', () => {
  assert.equal(chars('把按钮改好看'), 6)
  assert.equal(chars('make it pop'), 11)
  assert.equal(chars(''), 0)
  assert.equal(chars('换行\n也算'), 5)
  assert.equal(chars(undefined), 0)
})
