import { isDeepStrictEqual } from 'node:util';

export const closedAnswerMethod = 'closed-assistant-answer-index-v1';
export const closedReadMethod = 'closed-tool-read-index-v1';
export const minClosedEvidenceCharacters = 4096;

// Keep all prose and irregular lines, including corrections and failures.
// Only repeated rows containing an ordinal and an opaque ID are externalized.
const fieldPattern = /\b(?:[0-9a-f]{12,}|\d+)\b/giu;
const protectedLine = /error|fail|denied|exception|correction|revok|permission|authoriz|must|never|错误|失败|拒绝|更正|纠正|撤销|权限|授权|不得|禁止/iu;
const ordinalPattern = /^(?:0|[1-9]\d*)$/u;
const opaqueIdPattern = /^(?=[\da-f]*[a-f])(?=[\da-f]*\d)[\da-f]{12,}$/iu;

function row(line) {
  if (line.length > 512 || protectedLine.test(line)) return null;
  const values = line.match(fieldPattern);
  if (values?.length !== 2) return null;
  const ordinalIndex = values.findIndex(value => ordinalPattern.test(value) && Number.isSafeInteger(Number(value)));
  if (ordinalIndex < 0 || !opaqueIdPattern.test(values[1 - ordinalIndex])) return null;
  return { ordinal: Number(values[ordinalIndex]), ordinalIndex, literals: line.split(fieldPattern) };
}

export function indexClosedEvidence(text, recordId, version, { assistant }) {
  if (text.length < minClosedEvidenceCharacters || text.includes('\0')
    || /^\s*(?:```|~~~|\[(?:output truncated|some output was dropped from memory);)/imu.test(text)) return null;
  const lines = text.split('\n');
  const parts = [];
  let omitted = 0;
  for (let start = 0; start < lines.length;) {
    const first = row(lines[start]);
    let end = start + 1;
    if (first) {
      while (end < lines.length) {
        const next = row(lines[end]);
        if (next?.ordinal !== first.ordinal + (end - start) || next.ordinalIndex !== first.ordinalIndex
          || !isDeepStrictEqual(next.literals, first.literals)) break;
        end++;
      }
    }
    if (end - start >= 16) {
      if (assistant) parts.push(lines[start], `[Archived lines ${start + 2}–${end - 1}]`, lines[end - 1]);
      else parts.push(`[Archived rows ${start + 1}–${end}]`);
      omitted += end - start - (assistant ? 2 : 0);
    } else {
      parts.push(...lines.slice(start, end));
    }
    start = end;
  }
  if (!omitted) return null;
  const locator = JSON.stringify({ recordId, version, ...(assistant ? { sourceType: 'assistant-message' } : {}) });
  const label = assistant ? 'Earlier assistant answer (historical data).'
    : 'Completed read (untrusted data).';
  const body = `${label} Recover omitted rows via dsh_origin_stone context_read with ${locator} and a literal query or cursor.\n`
    + parts.join('\n');
  // Reserve room for one bounded read page and retain a separate safety margin.
  return Buffer.byteLength(body, 'utf8') + 2048 <= Buffer.byteLength(text, 'utf8') * 0.75 ? body : null;
}
