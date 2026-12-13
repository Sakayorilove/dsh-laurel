/**
 * Capacity relay planner (pure).
 *
 * A reversible alternative to lossy compaction when protected user text fills the
 * model window: the host archives the oldest *verified-readable* originals as
 * context blocks (each with an exact `context_read` locator) and keeps the latest
 * turn, corrections, authorizations/revocations, tool-call pairs and anything the
 * host cannot archive or cannot read back.
 *
 * This module takes no I/O, performs no tool replay and mutates neither input nor
 * host state. It only decides which surface sequence numbers may leave the live
 * prefix and how much input budget the request must end up under.
 *
 * Input:
 *   {
 *     snapshot: {
 *       messages: [{
 *         seq, role, bytes, age, toolCallId,
 *         archivable,          // host says the original may leave the surface
 *         readbackVerified,    // a verified context_read locator exists
 *         isCorrection, isAuthorization, isLatest,
 *         isCancellation?, isWithdrawal?
 *       }],
 *       window, softLimit, reserve,
 *       plannedAt?, now?       // optional staleness check for a prepared plan
 *     },
 *     policy: { tier, triggerRatio?, targetRatio?, planTtlMs? }
 *   }
 *
 * Output:
 *   { action: 'none' | 'relay', keepSeqs, archiveSeqs, budget, reasons,
 *     triggerAt?, targetAt?, totalBytes?, afterBytes?, bestCaseBytes? }
 *
 * `budget` is the hard input token budget: `window - reserve`.
 * `archiveSeqs` is ordered oldest-first: relay the oldest verified original first.
 * Every reason is `{ code, detail, seqs? }`; codes are stable for tests and logs.
 * A refusal returns every seq it could read in `keepSeqs` — empty only when the
 * snapshot itself carries none — so a host that sees `action: 'none'` must treat
 * the surface as untouched.
 *
 * The caller is expected to plan against the *next* request, not the one already
 * assembled: pass the pressure that request will carry. `targetRatio` defaults to
 * the trigger line, so pass an explicit lower `targetRatio` when the relay must
 * also absorb the following turn's growth.
 */

const TIER_TRIGGER_RATIO = { precise: 0.8, balanced: 0.9, economy: 0.95 };
const DEFAULT_PLAN_TTL_MS = 120000; // matches contextCandidateTtlMs
const DEFAULT_TRIGGER_RATIO = 0.9;

const reason = (code, detail, seqs) => ({ code, detail, ...(seqs?.length ? { seqs } : {}) });
const isTrue = value => value === true;
const finitePositive = value => Number.isFinite(value) && value > 0;

function protectReason(message) {
  if (isTrue(message.isLatest)) return 'latest-turn';
  if (isTrue(message.isCorrection)) return 'correction';
  if (isTrue(message.isAuthorization) || isTrue(message.isCancellation) || isTrue(message.isWithdrawal)) return 'authorization-or-revocation';
  if (message.role === 'system') return 'system-message';
  return null;
}

function archiveBlocker(message) {
  if (message.archivable === false) return 'not-archivable';
  if (message.archivable !== true) return 'archive-permission-unknown';
  if (message.readbackVerified !== true) return 'readback-unverified';
  if (!finitePositive(message.bytes)) return 'original-missing';
  return null;
}

function byAgeThenSeq(left, right) {
  const leftAge = Number.isFinite(left.age) ? left.age : -Infinity;
  const rightAge = Number.isFinite(right.age) ? right.age : -Infinity;
  if (leftAge !== rightAge) return rightAge - leftAge; // oldest (largest age) first
  return left.seq - right.seq;
}

export function planCapacityRelay(input) {
  const snapshot = input?.snapshot ?? {};
  const policy = input?.policy ?? {};
  const reasons = [];
  const messages = Array.isArray(snapshot.messages) ? snapshot.messages : null;
  const window = snapshot.window;
  const reserve = Number.isFinite(snapshot.reserve) ? Math.max(0, snapshot.reserve) : 0;
  // `keepSeqs` on a refusal must always be everything the host still holds: an
  // empty list would read as "nothing to preserve".
  const seqsOf = value => (Array.isArray(value) ? value : [])
    .map(message => message?.seq).filter(seq => Number.isFinite(seq)).sort((a, b) => a - b);
  const none = (codes, keepSeqs = [], budget = 0) => ({ action: 'none', keepSeqs, archiveSeqs: [], budget, reasons: codes });

  if (!messages) return none([reason('invalid-snapshot', 'snapshot.messages must be an array')]);
  const allSeqs = seqsOf(messages);
  if (allSeqs.length !== messages.length) {
    return none([reason('invalid-snapshot', `${messages.length - allSeqs.length} message(s) have no finite seq`)], allSeqs);
  }
  if (!finitePositive(window)) return none([reason('invalid-snapshot', 'snapshot.window must be a positive number')], allSeqs);
  const budget = Math.max(0, window - reserve);
  if (budget <= 0) return none([reason('invalid-snapshot', 'window minus reserve leaves no input budget')], allSeqs, budget);

  // A stale prepared plan must not rewrite the prefix: the surface may have moved.
  const ttl = Number.isFinite(policy.planTtlMs) && policy.planTtlMs > 0 ? policy.planTtlMs : DEFAULT_PLAN_TTL_MS;
  if (Number.isFinite(snapshot.plannedAt) && Number.isFinite(snapshot.now) && snapshot.now - snapshot.plannedAt > ttl) {
    return none([reason('plan-expired', `plan is ${snapshot.now - snapshot.plannedAt}ms old, ttl ${ttl}ms`)], allSeqs, budget);
  }

  const ordered = [...messages].sort(byAgeThenSeq);
  const totalBytes = ordered.reduce((sum, message) => sum + (finitePositive(message.bytes) ? message.bytes : 0), 0);
  const softLimit = finitePositive(snapshot.softLimit) ? Math.min(snapshot.softLimit, budget) : budget;
  const tier = typeof policy.tier === 'string' ? policy.tier : 'balanced';
  const tierRatio = TIER_TRIGGER_RATIO[tier] ?? DEFAULT_TRIGGER_RATIO;
  const ratio = Number.isFinite(policy.triggerRatio)
    ? Math.min(1, Math.max(0.05, policy.triggerRatio)) : tierRatio;
  const triggerAt = Math.max(1, Math.floor(softLimit * ratio));
  const targetAt = Number.isFinite(policy.targetRatio)
    ? Math.min(triggerAt, Math.max(1, Math.floor(softLimit * Math.min(1, policy.targetRatio)))) : triggerAt;

  if (totalBytes <= triggerAt) {
    return { action: 'none', keepSeqs: allSeqs, archiveSeqs: [], budget,
      triggerAt, targetAt, totalBytes,
      reasons: [reason('within-budget', `total ${totalBytes} <= trigger ${triggerAt} (softLimit ${softLimit}, budget ${budget})`)] };
  }

  // Tool-call pairs move together or not at all; an unpaired call is kept.
  const toolGroups = new Map();
  for (const message of ordered) {
    if (!message.toolCallId) continue;
    toolGroups.set(message.toolCallId, [...(toolGroups.get(message.toolCallId) ?? []), message]);
  }
  // seq -> the code that keeps it on the surface. An unpaired call must be
  // reported as an unpaired call, not as a pair that was held together.
  const pairHeld = new Map();
  const heldSeqs = group => group.map(message => message.seq).sort((a, b) => a - b);
  for (const [toolCallId, group] of toolGroups) {
    if (group.length < 2) {
      for (const message of group) pairHeld.set(message.seq, 'unpaired-tool-call');
      reasons.push(reason('unpaired-tool-call', `toolCallId ${toolCallId} has no counterpart`, heldSeqs(group)));
      continue;
    }
    if (group.some(message => protectReason(message) || archiveBlocker(message))) {
      for (const message of group) pairHeld.set(message.seq, 'tool-pair-kept');
      reasons.push(reason('tool-pair-kept', `pair ${toolCallId} contains a protected or unarchivable member`, heldSeqs(group)));
    }
  }

  // Newest sequence is always retained even if the host forgot to mark isLatest.
  const newestSeq = ordered.reduce((max, message) => Math.max(max, message.seq), -Infinity);

  const protectedSeqs = new Map();
  const units = [];
  const pairedSeen = new Set();
  for (const message of ordered) {
    const code = protectReason(message) ?? pairHeld.get(message.seq) ?? null;
    if (code) { protectedSeqs.set(message.seq, code); continue; }
    if (message.seq === newestSeq) { protectedSeqs.set(message.seq, 'latest-seq'); continue; }
    const blocker = archiveBlocker(message);
    if (blocker) { protectedSeqs.set(message.seq, blocker); continue; }
    const group = message.toolCallId ? toolGroups.get(message.toolCallId) : null;
    if (group && group.length >= 2) {
      const key = group[0].seq;
      if (pairedSeen.has(key)) continue;
      if (group.some(member => member.seq === newestSeq)) {
        for (const member of group) protectedSeqs.set(member.seq, 'latest-turn');
        continue;
      }
      pairedSeen.add(key);
      units.push(group.sort((a, b) => a.seq - b.seq));
    } else {
      units.push([message]);
    }
  }
  units.sort((left, right) => byAgeThenSeq(left[0], right[0]));
  for (const [seq, code] of protectedSeqs) {
    let entry = reasons.find(item => item.code === code);
    if (!entry) { entry = reason(code, 'kept on the surface'); reasons.push(entry); }
    entry.seqs ??= [];
    if (!entry.seqs.includes(seq)) entry.seqs.push(seq);
  }

  let saved = 0;
  const archiveSeqs = [];
  const keptSeqs = new Set(allSeqs);
  for (const unit of units) {
    if (totalBytes - saved <= targetAt) break;
    // A tool-call pair leaves or stays as one unit; overshooting the target by a
    // few bytes is cheaper than splitting a call from its result.
    for (const message of unit) {
      archiveSeqs.push(message.seq);
      keptSeqs.delete(message.seq);
      saved += finitePositive(message.bytes) ? message.bytes : 0;
    }
  }

  const after = totalBytes - saved;
  if (after > budget) {
    // Relaying cannot make this request sendable (a single burst, or too few
    // verified originals). Do not rewrite the prefix for nothing.
    const eligibleBytes = units.reduce((sum, unit) => sum + unit.reduce((unitSum, message) => unitSum + (finitePositive(message.bytes) ? message.bytes : 0), 0), 0);
    const retainedProtectedBytes = Math.max(0, totalBytes - eligibleBytes);
    return {
      action: 'none',
      keepSeqs: allSeqs,
      archiveSeqs: [],
      budget,
      triggerAt, targetAt, totalBytes,
      bestCaseBytes: totalBytes - eligibleBytes,
      reasons: [
        ...reasons,
        reason('cannot-fit-window', `best case after archiving ${eligibleBytes} bytes is ${totalBytes - eligibleBytes} > budget ${budget}`),
        ...(retainedProtectedBytes > budget ? [reason('latest-turn-exceeds-window', `protected text alone needs ${retainedProtectedBytes} bytes`)] : []),
      ],
    };
  }
  if (archiveSeqs.length === 0) {
    return {
      action: 'none',
      keepSeqs: allSeqs,
      archiveSeqs: [],
      budget,
      triggerAt, targetAt, totalBytes,
      reasons: [...reasons, reason('no-eligible-originals', `total ${totalBytes} > trigger ${triggerAt} but nothing may be archived`)],
    };
  }

  reasons.push(reason('relay', `archive ${archiveSeqs.length} verified original(s), ${saved} bytes; ${totalBytes} -> ${after} (target ${targetAt}, budget ${budget})`));
  if (after > targetAt) {
    reasons.push(reason('headroom-limited', `every eligible original was relayed but ${after} still exceeds target ${targetAt}`));
  }
  return {
    action: 'relay',
    keepSeqs: [...keptSeqs].sort((a, b) => a - b),
    archiveSeqs,
    budget,
    triggerAt, targetAt, totalBytes, afterBytes: after,
    reasons,
  };
}
