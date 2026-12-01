// Both bundles use the same descriptors. The Host resolves the live Agent
// and applies the gateway's access checks before invoking the draft endpoint.
//
// One endpoint carries every operation (`options`, `forge`, `record`). A cached
// browser half therefore can never ask for a wire method that an older host
// does not have -- the failure that looks like "the button does nothing".
const forgeJson = { mode: 'src-json' }
const forgeCodec = (name, type, accepts) => ({
  mode: 'strict',
  typeSymbol: name.includes('#') ? name : 'dsh-prompt-forge#' + name,
  jsonSchema: { type },
  create: () => ({
    parse(value) {
      if (!accepts(value)) throw new TypeError('Expected ' + name)
      return value
    },
  }),
})
const forgeRequest = forgeCodec('Request', 'object', (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && typeof value.op === 'string')
const forgeSession = forgeCodec('@deepseek-ai/dsh-session/types#SessionId', 'string', (value) =>
  typeof value === 'string' && value.length > 0 && value.length <= 256)
const forgeParameter = { name: 'request', wire: 'request', source: 'json', codec: forgeRequest }

export const FORGE_REMOTE = {
  package: 'dsh-prompt-forge',
  descriptors: ['library', 'draft'].map((method) => ({
    id: 'dsh-prompt-forge/' + method,
    service: 'promptForge',
    namespace: 'promptForge',
    method,
    invocation: { kind: 'direct' },
    parameters: method === 'draft'
      ? [{ name: 'agent', wire: 'agentId', source: 'lookup', lookup: 'agent', codec: forgeSession }, forgeParameter]
      : [forgeParameter],
    cancellation: { parameter: 'signal' },
    result: forgeJson,
  })),
}

/**
 * Only the library import/export has a size ceiling, because it is a file the
 * user picks. There is deliberately **no draft length limit**: a prompt is
 * prose, and a plugin that refuses one for being long is a plugin people
 * uninstall. The model's own context window is the real ceiling.
 */
export const MAX_IMPORT_CHARS = 256000
