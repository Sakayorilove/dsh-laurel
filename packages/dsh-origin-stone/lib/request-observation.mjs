import { createHash } from 'node:crypto';
const digest = value => createHash('sha256').update(value).digest('hex');
const number = value => Number.isSafeInteger(value) && value >= 0;
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const OPAQUE_REASONS = ['attachment', 'message-shape', 'unknown-block'];
const SECTIONS = ['configuration', 'system', 'tools', 'tool-history', 'message', 'unknown'];

/** Durable whitelist: observations contain no prompts, message bodies, paths,
 * credentials, tool arguments or hidden reasoning; hashes are diagnostics only. */
export function observationMetadata(value) {
  if (!value || value.version !== 1) return undefined;
  const out = { version: 1, boundary: 'llm-options-projection', wireKnown: false, cacheHitInferred: false };
  for (const key of ['identityHash', 'projectionHash', 'envelopeHash', 'toolsHash']) if (hash(value[key])) out[key] = value[key];
  for (const key of ['projectionBytes', 'observedBytes', 'prefixLowerBoundBytes', 'priorObservedBytes', 'chunkBytes', 'chunks', 'byteBound', 'hostInputEstimate', 'appendedProjectionBytes']) if (number(value[key])) out[key] = value[key];
  for (const key of ['bounded', 'opaque', 'comparable', 'toolsChanged']) if (typeof value[key] === 'boolean') out[key] = value[key];
  if (['initial', 'same-bounded-projection', 'append-only', 'changed-projection', 'opaque-projection'].includes(value.change)) out.change = value.change;
  if (value.prefixComparison === 'before-opaque') out.prefixComparison = value.prefixComparison;
  if (OPAQUE_REASONS.includes(value.opaqueReason)) out.opaqueReason = value.opaqueReason;
  if (SECTIONS.includes(value.firstChangedSection)) out.firstChangedSection = value.firstChangedSection;
  if (out.firstChangedSection === 'message' && number(value.firstChangedMessage)) out.firstChangedMessage = value.firstChangedMessage;
  return out;
}

/** Bounded fingerprints of DSH's pre-adapter projection. The adapter may
 * still change replay or serialization. Comparisons here never infer the
 * provider's cache behavior. */
export class RequestObservation {
  constructor({ maxIdentities = 128, maxBytes = 262144, chunkBytes = 1024 } = {}) {
    if (![maxIdentities, maxBytes, chunkBytes].every(value => number(value) && value > 0)) throw new TypeError('Invalid observation bounds');
    Object.assign(this, { maxIdentities, maxBytes, chunkBytes }); this.entries = new Map();
  }
  clear() { this.entries.clear(); }
  observe(options, access, units = {}) {
    const identityHash = digest(JSON.stringify(['v1', access.owner, access.domain, access.mode ?? 'real', access.project ?? null,
      access.workspace ?? null, access.session ?? null, access.task ?? null, options.provider, options.model, options.purpose ?? 'main']));
    const config = Object.fromEntries(['provider', 'model', 'reasoningEffort', 'temperature', 'maxTokens', 'stop'].filter(key => options[key] !== undefined).map(key => [key, options[key]]));
    const inputs = { config, system: options.system ?? null, tools: options.tools ?? [], toolHistory: options.toolHistory ?? null };
    const envelope = JSON.stringify(inputs);
    const sections = Object.values(inputs).map(value => digest(JSON.stringify(value)));
    const messages = [];
    const envelopeHash = digest(envelope), chunks = [], running = createHash('sha256');
    let pending = Buffer.alloc(0), projectionBytes = 0, observedBytes = 0, opaqueReason, opaqueBoundary, messageCount = 0;
    const append = value => {
      const bytes = Buffer.from(value); projectionBytes += bytes.length;
      const part = bytes.subarray(0, Math.max(0, this.maxBytes - observedBytes)); observedBytes += part.length;
      running.update(part); pending = Buffer.concat([pending, part]);
      while (pending.length >= this.chunkBytes) { chunks.push(digest(pending.subarray(0, this.chunkBytes))); pending = pending.subarray(this.chunkBytes); }
    };
    append(envelope); append('\n');
    for (const message of options.messages ?? []) {
      const messageStart = observedBytes;
      messageCount++;
      if (!Array.isArray(message.content) || !['system','developer','user','assistant','tool'].includes(message.role)) opaqueReason ??= 'message-shape';
      const content = (Array.isArray(message.content) ? message.content : []).map(block => {
        // Reasoning is compared by digest: equal bytes on both sides still prove a
        // stable prefix, and the text itself is never retained.
        if (block.type === 'reasoning') return { type: 'reasoning', digest: digest(String(block.text ?? '')) };
        if (block.type === 'text') return { type: 'text', text: block.text };
        if (block.type === 'tool-call') return { type: block.type, id: block.id, name: block.name, arguments: block.arguments };
        if (message.role === 'developer' && typeof block.toolName === 'string') {
          if (block.type === 'tool-addition') return { type: block.type, toolName: block.toolName, tool: block.tool };
          if (block.type === 'tool-removal') return { type: block.type, toolName: block.toolName };
        }
        if (block.type === 'image' || block.type === 'file') {
          opaqueReason ??= 'attachment';
          return { type: block.type, attachment: block.attachment, offloaded: block.offloaded };
        }
        opaqueReason ??= 'unknown-block';
        return { type: 'opaque-block' };
      });
      if (opaqueReason && !opaqueBoundary) {
        opaqueBoundary = { bytes: messageStart, messageIndex: messageCount - 1, hash: running.copy().digest('hex') };
      }
      const projected = JSON.stringify({ role: message.role, content, ...(message.toolCallId === undefined ? {} : { toolCallId: message.toolCallId }),
        ...(message.role === 'tool' ? { isError: message.isError ?? null } : {}) });
      if (observedBytes < this.maxBytes && messages.length < 1024) messages.push(digest(projected));
      append(projected); append('\n');
    }
    if (pending.length) chunks.push(digest(pending));
    const previous = this.entries.get(identityHash), projectionHash = running.digest('hex');
    const opaque = !!opaqueReason;
    const partial = opaque || !!previous?.opaqueReason;
    const comparable = !!previous;
    const prefixCap = Math.min(opaqueBoundary?.bytes ?? observedBytes, previous?.opaqueBoundary?.bytes ?? previous?.observedBytes ?? 0);
    const knownMessageCount = Math.min(messages.length, previous?.messages.length ?? 0,
      opaqueBoundary?.messageIndex ?? Infinity, previous?.opaqueBoundary?.messageIndex ?? Infinity);
    let equalChunks = 0;
    if (comparable) while (equalChunks < chunks.length && equalChunks < previous.chunks.length && chunks[equalChunks] === previous.chunks[equalChunks]) equalChunks++;
    // Hash equality at message boundaries also proves the final fractional chunk
    // of the previous projection. Never certify a prior byte/message cap as full.
    const appended = comparable && !partial && previous.envelopeHash === envelopeHash
      && previous.projectionBytes === previous.observedBytes && previous.projectionBytes <= observedBytes
      && previous.messageCount === previous.messages.length && messageCount > previous.messageCount
      && messages.length >= previous.messageCount && previous.messages.every((hash, i) => hash === messages[i]);
    const sameOpaqueBoundary = partial && opaqueBoundary && previous?.opaqueBoundary
      && opaqueBoundary.bytes === previous.opaqueBoundary.bytes && opaqueBoundary.hash === previous.opaqueBoundary.hash;
    const prefixLowerBoundBytes = appended ? previous.observedBytes
      : sameOpaqueBoundary ? prefixCap : Math.min(equalChunks * this.chunkBytes, prefixCap);
    const change = partial ? 'opaque-projection' : !previous ? 'initial'
      : appended ? 'append-only'
      : projectionHash === previous.projectionHash && projectionBytes === previous.projectionBytes ? 'same-bounded-projection' : 'changed-projection';
    let firstChangedSection, firstChangedMessage;
    if (appended) {
      firstChangedSection = 'message';
      firstChangedMessage = previous.messageCount;
    } else if (previous && (partial || change === 'changed-projection')) {
      const section = sections.findIndex((item, index) => item !== previous.sections[index]);
      if (section >= 0) firstChangedSection = SECTIONS[section];
      else {
        let index = 0;
        while (index < knownMessageCount && messages[index] === previous.messages[index]) index++;
        if (index < knownMessageCount || !partial && messages.length !== previous.messages.length) {
          firstChangedSection = 'message';
          firstChangedMessage = index;
        } else if (!partial) firstChangedSection = 'unknown';
      }
    }
    const row = { version: 1, identityHash, projectionHash, envelopeHash, projectionBytes, observedBytes,
      prefixLowerBoundBytes, priorObservedBytes: previous?.observedBytes ?? 0, chunkBytes: this.chunkBytes, chunks: chunks.length,
      bounded: projectionBytes > observedBytes, opaque, comparable,
      change, opaqueReason: opaqueReason ?? previous?.opaqueReason, firstChangedSection, firstChangedMessage,
      prefixComparison: partial && previous ? 'before-opaque' : undefined,
      toolsHash: sections[2], toolsChanged: previous ? sections[2] !== previous.sections[2] : undefined,
      appendedProjectionBytes: appended ? projectionBytes - previous.projectionBytes : undefined,
      byteBound: units.byteBound, hostInputEstimate: units.hostInputEstimate };
    this.entries.delete(identityHash); this.entries.set(identityHash, { chunks, sections, messages, messageCount, envelopeHash, projectionHash, projectionBytes, observedBytes, opaqueReason, opaqueBoundary });
    while (this.entries.size > this.maxIdentities) this.entries.delete(this.entries.keys().next().value);
    return observationMetadata(row);
  }
}
