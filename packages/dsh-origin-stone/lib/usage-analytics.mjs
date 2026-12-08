import { billUsage } from './billing.mjs';
import { inspectUsage } from './usage-ledger.mjs';

const PURPOSES = { main: '主对话', 'origin-stone-summary': '上下文摘要', 'origin-stone-associate': '语义召回', 'origin-stone-extract': '记忆提炼', 'origin-stone-delivery': '交付核查' };
const blank = () => ({ calls: 0, completeCalls: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0, reasoning: 0, tokens: 0, cny: 0, pricedCalls: 0, failedCalls: 0 });
const merge = (target, row, billing) => {
  target.calls++; if (row.outcome === 'failed' || row.outcome === 'cancelled') target.failedCalls++;
  if (row.outcome !== 'pending' && row.usageStatus === 'complete' && inspectUsage(row.usage).status === 'complete') {
    target.completeCalls++; target.input += row.usage.inputTokens; target.output += row.usage.outputTokens;
    target.cacheRead += row.usage.cacheReadTokens ?? 0; target.cacheWrite += row.usage.cacheWriteTokens ?? 0;
    target.reasoning += row.usage.reasoningTokens ?? 0; target.tokens += row.usage.totalTokens;
  }
  if (billing?.complete) { target.cny += billing.cny; target.pricedCalls++; }
};
/** Numeric owner-only aggregation. Never broadens the source/memory permissions. */
export function usageAnalytics(rows, samples) {
  const total = blank(), groups = new Map(), routes = new Map(), sessions = new Map(), days = new Map(), calls = [];
  let referenceCalls = 0, manualCalls = 0;
  for (const row of rows) {
    const billing = row.outcome !== 'pending' && row.usageStatus === 'complete' ? billUsage(row.usage, row.priceSnapshot) : null;
    merge(total, row, billing);
    if (billing?.complete) row.priceSnapshot.automatic ? referenceCalls++ : manualCalls++;
    const purpose = row.kind === 'main' ? 'main' : row.purpose || 'other';
    const route = JSON.stringify([row.provider, row.model]);
    for (const [map, id, meta] of [[groups, purpose, { id: purpose, label: PURPOSES[purpose] || (purpose.startsWith('origin-stone-') ? purpose.replace('origin-stone-', '源石 · ') : purpose) }],
      [routes, route, { provider: row.provider, model: row.model }], [sessions, row.scope.session, { session: row.scope.session, workspace: row.scope.workspace }], [days, row.at.slice(0, 10), { date: row.at.slice(0, 10) }]]) {
      if (!map.has(id)) map.set(id, { ...meta, ...blank() }); merge(map.get(id), row, billing);
    }
    calls.push({ id: row.id, at: row.at, purpose, label: PURPOSES[purpose] || purpose, provider: row.provider, model: row.model,
      session: row.scope.session, outcome: row.outcome, usageStatus: row.usageStatus, usage: row.usage,
      cny: billing?.complete ? billing.cny : null, price: row.priceSnapshot, elapsedMs: row.elapsedMs,
      costBasis: billing?.complete ? 'provider-usage-rated-estimate' : 'unavailable',
      ...(row.attemptId === undefined ? {} : { attemptId: row.attemptId }),
      ...(row.preparationId === undefined ? {} : { preparationId: row.preparationId }),
      ...(row.firstTextMs === undefined ? {} : { firstTextMs: row.firstTextMs }),
      ...(row.firstToolCallMs === undefined ? {} : { firstToolCallMs: row.firstToolCallMs }) });
    if (calls.length > 200) { calls.sort((a, b) => b.at.localeCompare(a.at)); calls.length = 200; }
  }
  const parts = {}, perTool = new Map(); let classifiedRequests = 0, estimatedInput = 0, totalRequests = 0;
  for (const sample of samples) {
    totalRequests++; if (!sample.breakdown) continue; classifiedRequests++; estimatedInput += sample.afterTokens;
    for (const [id, value] of Object.entries(sample.breakdown.parts ?? {})) if (Number.isFinite(value) && value >= 0) parts[id] = (parts[id] ?? 0) + value;
    for (const tool of sample.breakdown.toolResults ?? []) {
      const entry = perTool.get(tool.name) ?? { name: tool.name, tokens: 0, occurrences: 0 };
      entry.tokens += tool.tokens; entry.occurrences += tool.occurrences; perTool.set(tool.name, entry);
    }
  }
  return { ...total, callCount: total.calls, unpricedCalls: total.calls - total.pricedCalls, referenceCalls, manualCalls,
    purposes: [...groups.values()].sort((a, b) => b.tokens - a.tokens), routes: [...routes.values()].sort((a, b) => b.tokens - a.tokens),
    sessionCount: sessions.size, sessions: [...sessions.values()].sort((a, b) => b.tokens - a.tokens).slice(0, 30), days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-60),
    calls: calls.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200), callsLimit: 200,
    attribution: { parts, classifiedRequests, estimatedInput, totalRequests,
      toolResults: [...perTool.values()].sort((a, b) => b.tokens - a.tokens).slice(0, 30),
      basis: 'request-input-estimate; includes repeated history; tools are input context, not extra model calls' } };
}
