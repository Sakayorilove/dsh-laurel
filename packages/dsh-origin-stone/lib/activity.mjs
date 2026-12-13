import { randomUUID } from 'node:crypto';
import { architectureActivity, architectureStage, ARCHITECTURE_VERSION } from './architecture.mjs';

const labels = Object.freeze({
  memory: '整理并复核记忆', capture: '保存可见原文', extract: '整理记忆候选', context: '准备记忆包', recall: '提供本轮记忆参考', checkpoint: '保存上下文检查点', compress: '压缩会话上下文',
  restore: '恢复上下文', delivery: '核查回答依据', model: '辅助模型处理', settings: '更新自动工作设置',
  task: '更新任务进度', propose: '保存记忆候选', revise: '修改记忆候选', approve: '复核记忆',
  retract: '撤回记忆', erase: '删除记忆', correct: '更正原文', retention: '执行保留策略',
  recover: '恢复存储状态', replay: '运行隔离回放', experiment: '运行对照实验', evaluation: '更新评测记录',
  outcome: '记录方法结果', rules: '处理记忆规则', scope: '更新共享范围', associate: '寻找关联候选',
});
const destinations = Object.freeze({
  archive: '当前项目的原文档案', candidates: '当前项目的待复核候选', context: '当前会话的参考工作包',
  store: '当前访问范围的源石存储', settings: '源石自动工作设置', model: '当前会话的辅助模型',
  '当前会话的上下文与源石检查点': '当前会话的上下文与源石检查点',
  '当前会话的上下文压缩': '当前会话的上下文压缩',
  '当前会话的模型请求': '当前会话的模型请求', '当前会话的检查点与增量视图': '当前会话的检查点与增量视图',
  '当前会话的回答核查记录': '当前会话的回答核查记录',
  '压缩块原文回读': '压缩块原文回读', '压缩块来源复查': '压缩块来源复查',
  task: '当前项目的任务进度', scope: '跨项目资料共享授权', rules: '记忆提炼规则', evaluation: '隔离实验与评测记录',
  '藏忆阁指纹': '藏忆阁指纹', '藏忆阁回填': '藏忆阁回填',
});
const details = Object.freeze({
  'delivery-incomplete': '自动核查未完成',
  'recall-usage-unavailable': '本次记忆召回已返回，但使用记录未能完整保存。',
  'recall-stale': '会话或来源已变化，本次未采用旧的召回结果。',
  'curation-fingerprint-unavailable': '藏忆阁指纹索引本次未更新。',
  'curation-backfill-interrupted': '藏忆阁回填本次未完成。',
  'task-continues': '源石辅助功能暂不可用，主任务继续；无需重跑已完成操作。',
  'candidate-only': '结果已存为待复核候选，尚未生效。', 'context-prepared': '参考工作包已准备；是否送入模型由宿主确认。',
  'context-empty': '本轮没有选出可用参考。', 'review-required': '结果需要复核，尚不能确认完成。',
  'archive-checked': '可见原文已存档或核对，数字表示本次处理量。',
  'budget-wait': '自动维护预算暂不足，等待下一预算窗口。', 'operation-complete': '处理已完成。', 'operation-failed': '本次处理失败。', 'operation-cancelled': '本次处理已取消。',
});
const units = new Set(['条', '段', '项', '次', '字节', '字符', 'token', 'ms', '条增量', '项待复核']);
const metricLabels = new Set(['原文', '候选', '参考记录', '估计参考用量', '输入字节', '覆盖原文', '外置片段', '摘要片段',
  '输入与预留估计', '输入与输出预留', '模型容量', '核查主张', '依据不足或冲突', '输入 token', '输出 token', '总 token', '耗时', '检查记录', '关联候选', '已提供记录', '估计记忆长度', '提供文字', '失效来源提醒',
  '结果记录', '任务步骤', '清除记录', '冲突', '授权结果', '回读估计', '已核查片段', '待核查片段', '输出上限']);
const phases = new Set(['optional-system-prompt', 'optional-stopping', 'memory-schedule', 'capture', 'capture-oversize',
  'capture-processing', 'automatic-context', 'goal-handoff', 'recall-restore', 'context-accounting', 'work-mode-semantic',
  'recall-input-budget', 'recall-slow', 'recall-worker', 'curated-recall', 'recall-critical-budget', 'recall',
  'context-guidance', 'request-projection-estimate', 'memory-read-demand', 'bounded-tools', 'context-fold',
  'request-budget-observation', 'context-activity', 'recall-usage', 'curation-fingerprint', 'curation-backfill']);
const codes = new Set(['OPTIONAL_PLUGIN_FAILURE', 'CONTEXT_RELIABILITY_PENDING', 'ABORT_ERR', 'INVALID_INPUT', 'FORBIDDEN', 'NOT_FOUND', 'VERSION_CONFLICT', 'OPERATION_FAILED',
  'TIMEOUT', 'INVALID_RESPONSE', 'OUTPUT_LIMIT', 'DELIVERY_PARTIAL', 'RECALL_STALE', 'CONTEXT_RELIABILITY_READY', 'CONTEXT_WINDOW_EXCEEDED', 'CONTEXT_RELIABILITY_LIMIT', 'ALIGNMENT_REQUIRES_REVIEW', 'ALIGNMENT_CHECKED', 'CONTEXT_BLOCK_REQUIRES_REVIEW', 'CONTEXT_BLOCK_WITHDRAWN', 'CONTEXT_NO_NET_SHRINK', 'CONTEXT_BLOCK_READ', 'CONTEXT_READ_BUDGET_REFUSED', 'AUXILIARY_SETTLED', 'AUXILIARY_NOT_COMPLETED', 'CONTEXT_BLOCK_FOLDED', 'CONTEXT_PREPARING', 'CONTEXT_SUMMARY_INPUT_LIMIT']);
const statuses = new Set(['running', 'succeeded', 'failed', 'cancelled', 'unknown']);
const number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
const text = (table, value) => typeof value === 'string' ? (Object.hasOwn(table, value) ? table[value] : Object.values(table).find(item => item === value)) : undefined;
function scopeOf(access, global = false) {
  if (!access || ![access.owner, access.domain].every(value => typeof value === 'string' && value.length)) return null;
  if (!global && ![access.project, access.session].every(value => typeof value === 'string' && value.length)) return null;
  return { owner: access.owner, domain: access.domain, mode: access.mode ?? 'real',
    ...(global ? { global: true } : { project: access.project, session: access.session, workspace: access.workspace ?? null }) };
}
function publicDetails(input = {}) {
  const out = {};
  const progress = input.progress;
  if (progress && ['prepare', 'summary', 'validate', 'commit', 'complete'].includes(progress.stage)
    && Number.isSafeInteger(progress.completed) && Number.isSafeInteger(progress.total)
    && progress.completed >= 0 && progress.total >= progress.completed && progress.total <= 10000)
    out.progress = { stage: progress.stage, completed: progress.completed, total: progress.total };
  if (Number.isSafeInteger(input.count) && number(input.count) && units.has(input.unit)) { out.count = input.count; out.unit = input.unit; }
  if (Array.isArray(input.metrics)) out.metrics = input.metrics.slice(0, 12).flatMap(metric => metric && metricLabels.has(metric.label)
    && number(metric.value) && units.has(metric.unit) ? [{ label: metric.label, value: metric.value, unit: metric.unit }] : []);
  const detail = text(details, input.detail); if (detail) out.detail = detail;
  const code = typeof input.technical === 'string' ? input.technical : input.technical?.code;
  if (codes.has(code)) out.technical = code;
  if (phases.has(input.phase)) out.phase = input.phase;
  if (codes.has(input.cause)) out.cause = input.cause;
  return out;
}
/** Only finite, public diagnostic categories cross the activity boundary. */
export function activityFailure(error) {
  const cancelled = error?.name === 'AbortError' || ['ABORT_ERR', 'AUXILIARY_CANCELLED', 'CONTEXT_SUMMARY_CANCELLED'].includes(error?.code);
  const technical = ({ AUXILIARY_TIMEOUT: 'TIMEOUT', AUXILIARY_INVALID_RESPONSE: 'INVALID_RESPONSE',
    AUXILIARY_OUTPUT_LIMIT: 'OUTPUT_LIMIT', AUXILIARY_CAPACITY: 'CONTEXT_WINDOW_EXCEEDED',
    CONTEXT_SUMMARY_TIMEOUT: 'TIMEOUT', CONTEXT_SUMMARY_OUTPUT_LIMIT: 'OUTPUT_LIMIT', CONTEXT_SUMMARY_OUTPUT_BYTES_LIMIT: 'OUTPUT_LIMIT',
    CONTEXT_SUMMARY_INVALID_JSON: 'INVALID_RESPONSE', CONTEXT_SUMMARY_INVALID_OBJECT: 'INVALID_RESPONSE',
    CONTEXT_SUMMARY_INCOMPLETE: 'INVALID_RESPONSE', CONTEXT_SUMMARY_EMPTY_TEXT: 'INVALID_RESPONSE' })[error?.code]
    || (error?.name === 'TimeoutError' ? 'TIMEOUT' : codes.has(error?.code) ? error.code : 'OPERATION_FAILED');
  return { status: cancelled ? 'cancelled' : 'failed', detail: cancelled ? 'operation-cancelled' : 'operation-failed',
    technical: cancelled ? 'ABORT_ERR' : technical };
}

/** Ephemeral activity is metadata only; caller identity never comes from action JSON. */
export class ActivityMonitor {
  #entries = []; #closed = false;
  start(action, destination, access, input = {}) {
    const scope = scopeOf(access, action === 'settings' && input.global === true);
    const destinationLabel = text(destinations, destination);
    if (this.#closed || !scope || !Object.hasOwn(labels, action) || !destinationLabel) return null;
    const event = { id: randomUUID(), at: new Date().toISOString(), status: 'running', action,
      destination: destinationLabel, ...publicDetails(input), ...architectureActivity(action, input) };
    this.#entries.push({ scope, event });
    if (this.#entries.length > 200) this.#entries.splice(0, this.#entries.length - 200);
    return event.id;
  }
  /** Record a stage only when the owning operation actually reaches it. */
  progress(id, component, input = {}) {
    if (this.#closed || !architectureStage(component)) return false;
    const entry = this.#entries.find(value => value.event.id === id);
    if (!entry || entry.event.status !== 'running') return false;
    const path = [...(entry.event.path ?? []), component].filter((value, index, values) => index === 0 || value !== values[index - 1]).slice(-24);
    entry.event = { ...entry.event, ...publicDetails(input), component, path, at: new Date().toISOString() };
    return true;
  }
  finish(id, status, input = {}) {
    if (this.#closed || !statuses.has(status) || status === 'running') return;
    const entry = this.#entries.find(value => value.event.id === id);
    if (!entry || entry.event.status !== 'running') return;
    entry.event = { ...entry.event, ...publicDetails(input), status, at: new Date().toISOString() };
  }
  run(action, destination, access, fn, summarize = () => ({}), input = {}) {
    const id = this.start(action, destination, access, input);
    const success = value => {
      let result;
      try { result = summarize(value) ?? {}; } catch { result = { status: 'unknown', detail: 'review-required' }; }
      this.finish(id, statuses.has(result.status) && result.status !== 'running' ? result.status : 'unknown', result);
      return value;
    };
    const fail = error => { const result = activityFailure(error); this.finish(id, result.status, result); throw error; };
    try {
      const result = fn(id);
      return result && typeof result.then === 'function' ? Promise.resolve(result).then(success, fail) : success(result);
    } catch (error) { return fail(error); }
  }
  snapshot(access) {
    const scope = scopeOf(access);
    if (this.#closed || !scope) return { available: false, events: [] };
    return { available: true, architectureVersion: ARCHITECTURE_VERSION, events: this.#entries.filter(entry => ['owner', 'domain', 'mode'].every(key => entry.scope[key] === scope[key])
      && (entry.scope.global === true || ['project', 'session', 'workspace'].every(key => entry.scope[key] === scope[key])))
      .map(entry => structuredClone(entry.event)) };
  }
  close() { this.#closed = true; this.#entries = []; }
}

/** Explicit adverse outcomes override normal return; unknown results are never advertised as success. */
export function activityResult(result) {
  if (result == null) return { status: 'unknown', detail: 'review-required' };
  if (result.applied === false || result.activated === false || result.usable === false || result.ok === false
    || result.report?.outcome === 'failed' || result.gate?.reviewEligible === false) return { status: 'failed', detail: 'review-required' };
  if (result.state === 'budget-held') return { status: 'unknown', detail: 'budget-wait' };
  if (['failed', 'stale'].includes(result.state)) return { status: 'failed', detail: 'review-required' };
  if (['paused', 'queued', 'running'].includes(result.state)) return { status: 'unknown', detail: 'review-required' };
  if (result.state === 'cancelled') return { status: 'cancelled', detail: 'operation-cancelled' };
  if (result.status === 'cancelled') return { status: 'cancelled', detail: 'operation-cancelled' };
  if (['failed', 'refused', 'budget-refused', 'blocked', 'error', 'rejected'].includes(result.status)
    || result.budget?.state === 'host-input-over-budget') return { status: 'failed', detail: 'review-required' };
  if (['unknown', 'unresolved', 'requires-review', 'unknown-window'].includes(result.status)
    || result.budget?.state === 'unknown-window') return { status: 'unknown', detail: 'review-required' };
  return { status: 'succeeded', detail: 'operation-complete' };
}

