import { AssistantStreamAccumulator } from '@deepseek-ai/dsh-llm';
import { shape, types, sanitizeStreamChunk } from './stream-repair.mjs';

/**
 * Diagnose one chunk with the host's own strict validator; valid chunks retain
 * their exact identity. Paths are the only detail that ever leaves here.
 */
export function streamChunkProblem(chunk) {
  try {
    // One chunk at a time: never retain a second model transcript in memory.
    new AssistantStreamAccumulator().push({ time: 0, chunk });
    return null;
  } catch {
    let detail;
    try { detail = shape(chunk); } catch { detail = null; }
    let type = 'other';
    try { if (types.has(chunk?.type)) type = chunk.type; } catch {}
    return { type, ...(detail ?? { path: '$', reason: 'host-validation' }) };
  }
}

export { sanitizeStreamChunk };
