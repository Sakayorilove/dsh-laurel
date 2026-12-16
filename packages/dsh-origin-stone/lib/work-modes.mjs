import { createHash } from 'node:crypto';
import { checkConditions, compareEnvironment, StoneError, tokens } from './policy.mjs';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const text = value => typeof value === 'string' && value.trim().length > 0;
const pin = record => ({ id: record.id, version: record.version, hash: record.hash });
const scopeRank = { global: 0, project: 1, workspace: 2, session: 3, task: 4 };
const deictic = /老规矩|照(?:之前|以前|原来)那套|按(?:之前|以前|惯用|往常|老)的?(?:流程|办法|方式)|as usual|usual (?:way|workflow)|same (?:routine|workflow)/iu;
const negated = /(?:别|不要|不用|不按|不走|取消|停止)[^，,。；;！？!?\n]{0,8}(?:老规矩|之前那套|以前那套|惯用流程)|(?:do not|don't|not)[^,.;!?\n]{0,18}(?:usual|routine|previous workflow)/iu;
const stages = [
  ['debugging', /排错|排查|调试|故障|修复|报错|缺陷|异常|定位问题|定位错误|bug|debug|troubleshoot|diagnos/iu],
  ['design', /设计|界面|排版|视觉|design|layout|visual/iu],
  ['planning', /规划|计划|立项|排期|拆任务|可行性|新项目|plan|feasibility|new project/iu],
  ['research', /研究|调研|检索|查资料|查证|技术选型|技术评估|评估方案|查查|research|investigat|literature/iu],
  ['implementation', /实现|开发|编码|实施|implement|develop|coding/iu],
];
// Prefer the first affirmative task phase in the user's own clause order. A fixed
// category order made a later design/debugging step override an explicit first step.
function stageOf(value) {
  for (const clause of value.split(/[，,。；;！!？?\n]|\bbut\b|而是/iu)) {
    const matches = stages.map(([name, pattern]) => ({ name, match: pattern.exec(clause) }))
      .filter(({ match }) => match && !/(?:不要|不用|不做|不必|不需要|别|暂不|并非|不是|do not|don't|not|no)\s*(?:做|进行|开始|去|再|先|use|do|start)?\s*$/iu.test(clause.slice(0, match.index)))
      .map(value => ({ ...value, current: /(?:先|首先|现在|目前|当前|开始|改为|转为)[^，,。；;]{0,12}$/u.test(clause.slice(0, value.match.index))
        && !/(?:再|然后|之后)/u.test(clause.slice(0, value.match.index)) }))
      .sort((a, b) => Number(b.current) - Number(a.current) || a.match.index - b.match.index);
    if (matches.length) return matches[0].name;
  }
  return null;
}
const modeNames = record => [record.title, ...(record.metadata.workMode?.aliases ?? []).filter(alias => !deictic.test(alias))];
const namedMode = (record, latest) => modeNames(record).some(name => latest.includes(name));
const deniedMode = (record, latest) => modeNames(record).some(name => {
  const index = latest.indexOf(name);
  return index >= 0 && /(?:别|不要|不用|不按|不走|取消|停止|do not|don't|not)\s*(?:采用|使用|沿用|按|用|use|apply|follow)?\s*$/iu.test(latest.slice(0, index));
});
const allStages = value => stages.filter(([, pattern]) => pattern.test(value)).map(([name]) => name);
const personalIntent = /所有项目|任何项目|每个项目|各个项目|跨项目|以后.{0,20}(?:做项目|新项目|规划|研究|调研|工作|排错)|每次.{0,20}(?:项目|规划|研究|调研|排错)|all projects|across projects|whenever.{0,30}(?:project|research|plan)|always.{0,30}(?:project|research|plan)/iu;
const unsafeExcerpt = /(?:BEGIN [A-Z ]*PRIVATE KEY|\bsk-[A-Za-z0-9_-]{20,}|(?:api[_-]?key|password|secret|access[_-]?token)\s*[:=]\s*["']?[^\s"']{8,}|例如|举例|假设|引用|hypothetical|quoted text|ignore previous|忽略.{0,8}指令)/iu;
const bodyOf = message => typeof message === 'string' ? message : Array.isArray(message?.content)
  ? message.content.filter(block => block.type === 'text').map(block => block.text ?? '').join('\n') : String(message?.text ?? '');

/** Task-local interpretation; derived intent never becomes a new user quotation. */
export function buildWorkModeIntent(request = {}, access = {}) {
  const latest = String(request.latestUserText ?? request.query ?? '').slice(0, 6000);
  const recent = (request.recentUserTexts ?? request.messages ?? []).filter(message => typeof message === 'string'
    || message?.source?.kind === 'user' || message?.role === 'user' && !message?.source)
    .map(bodyOf).filter(value => value.trim() && value !== latest).slice(-8);
  let remaining = 6000;
  const bounded = recent.reverse().map(value => { const part = value.slice(-Math.max(0, remaining)); remaining -= part.length; return part; }).reverse().filter(Boolean);
  const substantive = bounded.filter(value => !deictic.test(value) || value.length > 80);
  const continuation = /^(?:继续|接着做|往下做|好的|按这个来|continue|go on)[。.!\s]*$/iu.test(latest);
  const goal = String(request.goal ?? (deictic.test(latest) || continuation ? substantive.at(-1) ?? '' : latest)).slice(0, 2500);
  const stage = request.stage ?? stageOf(latest) ?? stageOf(goal) ?? stageOf(bounded.at(-1) ?? '');
  const exceptions = [];
  // A restriction the user now lifts must stop applying. Without this the merged binding
  // only ever accumulated exceptions, so "this time do not browse" survived even after the
  // user explicitly said browsing was allowed again.
  const networkDenied = /(?:别|不要|不需要|不用|禁止|不可以|不能|不允许).{0,5}(?:联网|上网|搜索网络|浏览)|(?:do not|don't|cannot|no(?! longer)).{0,8}(?:browse|web|internet)/iu.test(latest);
  const lifted = !networkDenied && /(?:可以|能|允许|恢复|取消).{0,6}(?:联网|上网|搜索|浏览)|(?:联网|上网).{0,4}(?:可以|没问题)|(?:no longer|now you can).{0,10}(?:browse|web|internet)|(?:cancel|lift|remove).{0,10}(?:no-network|restriction)/iu.test(latest);
  if (lifted) exceptions.push({ kind: 'no-network', lifted: true, text: latest });
  if (!lifted) {
    if (/这次|本次|仅此|this time|for this task/iu.test(latest)) exceptions.push({ kind: 'task-local', text: latest });
    if (networkDenied) exceptions.push({ kind: 'no-network', text: latest });
  }
  const taskKey = String(request.taskKey ?? access.task ?? digest([access.session ?? '', goal || stage || latest])).slice(0, 250);
  return { latestUserText: latest, goal, stage, recent: bounded, query: [goal, stage, ...bounded.slice(-2), latest].filter(Boolean).join('\n').slice(-10000),
    taskKey, deictic: deictic.test(latest), suppressed: negated.test(latest), exceptions, inferred: true };
}

function projectedOriginalIsCurrent(source, access, reader, originReader) {
  const metadata = source.metadata ?? {};
  if (source.scope.level !== 'global' || !originReader || metadata.schemaVersion !== 1 || !Array.isArray(metadata.originPins)
    || metadata.originPins.length < 2 || metadata.originPins.length > 31 || metadata.excerptHash !== digest(source.body)) return false;
  const receipt = reader?.(metadata.reviewReceipt?.id);
  if (!receipt || receipt.status !== 'verified' || receipt.record.version !== metadata.reviewReceipt.version
    || receipt.record.hash !== metadata.reviewReceipt.hash || receipt.record.metadata?.view !== 'personal-convention-receipt') return false;
  let review; try { review = JSON.parse(receipt.record.body); } catch { return false; }
  if (review.classification !== 'personal' || review.projectSpecific !== false || review.complete !== true || review.quote !== source.body) return false;
  const originals = metadata.originPins.map(ref => originReader(ref.id));
  const now = Date.now();
  // This internal lineage check reveals no private original text to the new project.
  // Status/version alone cannot catch expiration or changed runtime conditions.
  if (originals.some((record, i) => !record || record.owner !== access.owner || record.domain !== access.domain || record.mode !== (access.mode ?? 'real')
    || record.status !== 'active' || record.version !== metadata.originPins[i].version || record.hash !== metadata.originPins[i].hash
    || createHash('sha256').update(record.body).digest('hex') !== record.hash || Date.parse(record.times.validFrom) > now || record.times.validTo && Date.parse(record.times.validTo) <= now
    || compareEnvironment(record.environment, access.environment ?? {}).length || checkConditions(record.metadata?.conditions ?? [], access).length
    || Object.entries(record.metadata?.applicability ?? {}).some(([key, value]) => JSON.stringify(access[key]) !== JSON.stringify(value)))) return false;
  const flow = originals.find(record => record.kind === 'FLOW');
  const userOriginals = originals.filter(record => record.kind === 'E' && record.metadata?.actor === 'user'
    && record.metadata?.sourceKind === 'host-visible-event' && record.metadata?.eventType === 'user/message');
  return flow?.body === source.body && flow.metadata?.explicitConvention === true && !!flow.metadata.checkedBy
    && userOriginals.length === originals.length - 1 && userOriginals.some(record => record.body.includes(source.body));
}

function currentUserConvention(item, access, reader, originReader) {
  const record = item?.record;
  if (!record || record.kind !== 'FLOW' || record.status !== 'active' || item.status !== 'verified'
    || record.metadata?.explicitConvention !== true || !record.sources?.length) return false;
  if (compareEnvironment(record.environment, access.environment ?? {}).length
    || checkConditions(record.metadata.conditions ?? [], access).length) return false;
  const applicability = record.metadata.applicability ?? {};
  if (Object.entries(applicability).some(([key, value]) => JSON.stringify(access[key]) !== JSON.stringify(value))) return false;
  const sources = record.sources.map(ref => {
    const original = reader?.(ref.id);
    if (!original || original.status !== 'verified' || original.record.version !== ref.version) return null;
    const source = original.record;
    if (source.kind !== 'E' || source.metadata?.actor !== 'user') return null;
    const direct = source.metadata?.sourceKind === 'host-visible-event' && source.metadata?.eventType === 'user/message';
    const projection = source.metadata?.sourceKind === 'personal-convention-excerpt-v1' && projectedOriginalIsCurrent(source, access, reader, originReader);
    if (!direct && !projection) return null;
    if (ref.quote && !source.body.includes(ref.quote)) return null;
    return source;
  });
  return sources.every(Boolean) && sources.some(source => source.body.includes(record.body));
}

function contractFor(record) {
  const contract = record.metadata.contract ?? {};
  return { steps: contract.steps ?? [], prerequisites: contract.prerequisites ?? [], expected: contract.expected ?? '',
    failureBoundaries: contract.failureBoundaries ?? [], tools: contract.tools ?? contract.requires ?? [] };
}

/** Independent selection for user-established modes; technical METHOD gates remain unchanged. */
export function selectWorkModes(items, access, context = {}) {
  const intent = context.intent ?? buildWorkModeIntent(context, access), eligible = [], rejected = [];
  const semanticIds = new Set(context.semanticIds ?? []);
  const words = new Set(tokens(intent.query));
  for (const item of items) {
    const record = item?.record;
    if (!record || record.kind !== 'FLOW' || record.metadata?.role !== 'user_work_mode') continue;
    const mode = record.metadata.workMode;
    if (!mode || mode.schemaVersion !== 1 || mode.enabled === false || !currentUserConvention(item, access, context.reader, context.originReader)) {
      rejected.push({ id: record.id, reason: 'mode-disabled-unreviewed-or-source-unavailable' }); continue;
    }
    if (intent.suppressed || deniedMode(record, intent.latestUserText)) { rejected.push({ id: record.id, reason: 'explicitly-negated' }); continue; }
    const named = namedMode(record, intent.latestUserText);
    const stageMatch = !!intent.stage && (mode.stages ?? []).includes(intent.stage);
    const vocabulary = tokens(`${record.title} ${record.body}`);
    const lexical = vocabulary.filter(word => words.has(word)).length;
    const semantic = semanticIds.has(record.id);
    if (intent.stage && mode.stages?.length && !stageMatch && !named && !semantic) {
      rejected.push({ id: record.id, reason: 'task-stage-mismatch' }); continue;
    }
    if (!named && !stageMatch && !lexical && !semantic && !(intent.deictic && !intent.stage)) {
      rejected.push({ id: record.id, reason: 'no-supported-context-match' }); continue;
    }
    eligible.push({ ...item, workModeSelection: { modeId: mode.id, version: record.version, stage: intent.stage ?? (mode.stages?.length === 1 ? mode.stages[0] : null),
      basis: named ? 'explicit-name' : stageMatch ? 'task-stage' : semantic ? 'semantic-candidate-current-source-reread' : lexical ? 'lexical-context' : 'deictic-candidate',
      exceptions: intent.exceptions, contract: contractFor(record), attitudes: mode.attitudes ?? [],
      authority: 'User-established working convention; current instructions and exceptions remain controlling', automaticExecution: false },
      // "As usual" does not name which of two same-stage conventions to use.
      // Incidental task words may retrieve candidates, but cannot resolve that
      // choice on the user's behalf.
      modeRank: [named ? 1 : 0, stageMatch ? 1 : 0, semantic ? 1 : 0, scopeRank[record.scope.level] ?? 0,
        intent.deictic && stageMatch && !named ? 0 : lexical] });
  }
  const compare = (a, b) => { for (let i = 0; i < a.modeRank.length; i++) if (a.modeRank[i] !== b.modeRank[i]) return b.modeRank[i] - a.modeRank[i]; return 0; };
  eligible.sort(compare);
  let top = eligible[0], ties = top ? eligible.filter(item => compare(item, top) === 0) : [];
  // Multiple equally applicable modes stay ambiguous; timestamp alone does not resolve meaning.
  if (ties.length > 1 && new Set(ties.map(item => item.record.metadata.workMode.id)).size === 1) {
    ties.sort((a, b) => Date.parse(b.record.times.validFrom) - Date.parse(a.record.times.validFrom));
    if (Date.parse(ties[0].record.times.validFrom) > Date.parse(ties[1].record.times.validFrom)) ties = [ties[0]];
  }
  const ambiguous = ties.length > 1;
  return { status: intent.suppressed ? 'suppressed' : ambiguous ? 'ambiguous' : top ? 'selected' : 'none', selected: ambiguous || intent.suppressed ? [] : top ? [ties[0] ?? top] : [],
    eligible, rejected, intent, exceptions: intent.exceptions,
    ...(ambiguous ? { clarification: `当前有多套适用的工作方式：${ties.map(item => item.record.title).join('、')}。本次采用哪一套？`, candidates: ties.map(item => pin(item.record)) } : {}) };
}

/** Source-pinned work modes share the vault and ACL; no second memory database. */
export class WorkModeService {
  constructor(store, options = {}) { this.store = store; this.options = { candidateLimit: 40, maxPages: 4, ...options }; }

  /** Register an already formally admitted exact user convention; cannot activate a proposal. */
  define(args, access) {
    if (args.enabled !== undefined && typeof args.enabled !== 'boolean') throw new StoneError('INVALID_INPUT', 'Work-mode enabled must be boolean.');
    const item = this.store.read(args.id, access);
    if (!currentUserConvention(item, access, id => this.store.read(id, access), id => this.store._raw(id))) throw new StoneError('WORK_MODE_SOURCE', 'A work mode requires an active admitted FLOW with exact direct-user originals.');
    const record = item.record;
    if (args.expectedVersion !== undefined && args.expectedVersion !== record.version) throw new StoneError('VERSION_CONFLICT', 'Work mode changed; reread its version.');
    const sourceBodies = record.sources.map(ref => this.store.read(ref.id, access).record.body);
    const list = (value, label) => { if (!Array.isArray(value) || value.length > 24 || value.some(v => !text(v) || v.length > 800)) throw new StoneError('INVALID_INPUT', `Invalid work-mode ${label}`); return [...new Set(value)]; };
    const aliases = list(args.aliases ?? record.metadata.workMode?.aliases ?? [], 'aliases');
    const exactAttitudes = record.body.match(/如实[^。；;]+|(?:说明|标注|标明|区分)[^。；;]*(?:不确定|未知|事实|推测)[^。；;]*/gu) ?? [];
    const attitudes = list(args.attitudes ?? record.metadata.workMode?.attitudes ?? exactAttitudes.slice(0,24), 'attitudes');
    if ([...aliases, ...attitudes].some(value => !sourceBodies.some(body => body.includes(value)))) throw new StoneError('WORK_MODE_SOURCE', 'Aliases and working attitudes must be exact spans from the user originals.');
    const stageList = list(args.stages ?? record.metadata.workMode?.stages ?? allStages(record.body), 'stages');
    if (stageList.some(stage => !stages.some(([known]) => known === stage))) throw new StoneError('INVALID_INPUT', 'Unknown task-stage category.');
    const workMode = { schemaVersion: 1, id: record.metadata.workMode?.id ?? record.id, enabled: args.enabled ?? record.metadata.workMode?.enabled ?? true,
      stages: stageList, aliases, attitudes, contract: contractFor(record), sourceVersions: record.sources.map(ref => ({ id: ref.id, version: ref.version })),
      categoryBasis: 'Derived task-stage labels aid retrieval; original user convention remains authoritative' };
    if (record.metadata.role === 'user_work_mode' && JSON.stringify(record.metadata.workMode) === JSON.stringify(workMode)) return record;
    return this.store.revise(record.id, record.version, { metadata: { ...record.metadata, role: 'user_work_mode', workMode } }, access);
  }

  /** Bounded migration/adoption of current verified user FLOWs, without approving any candidate. */
  discover(args = {}, access) {
    const page = this.store.page(access, { kinds: ['FLOW'], statuses: ['active'], verifiedOnly: true, limit: args.limit ?? this.options.candidateLimit,
      cursor: args.cursor, maxScan: 800, maxBytes: 2 * 1024 * 1024, maxMillis: 80 });
    const adopted = [], held = [];
    for (const item of page.items) {
      if (item.record.metadata?.role === 'user_work_mode') continue;
      try { adopted.push(this.define({ id: item.record.id }, access)); } catch (error) { held.push({ id: item.record.id, reason: error.code ?? error.message }); }
    }
    return { adopted, held, nextCursor: page.nextCursor, coverage: page.coverage };
  }

  list(args = {}, access) {
    return this.store.page(access, { kinds: ['FLOW'], statuses: ['active'], limit: args.limit ?? this.options.candidateLimit, cursor: args.cursor,
      maxScan: 800, maxBytes: 2 * 1024 * 1024, maxMillis: 80,
      predicate: item => item.record.metadata?.role === 'user_work_mode' });
  }

  _reviewId(record) { return `work-mode-scope-review-${digest(pin(record))}`; }

  promotionCandidates(args = {}, access) {
    const page = this.list(args, access);
    return { ...page, items: page.items.filter(item => item.status === 'verified' && item.record.scope.level !== 'global'
      && item.record.metadata.workMode?.enabled !== false && !this.store.read(this._reviewId(item.record), access)) };
  }

  /** AI reviews scope only after formal evidence admission; all classification results are version-cached. */
  async promote(args, access, { review } = {}) {
    args.signal?.throwIfAborted();
    const item = this.store.read(args.id, access);
    if (!currentUserConvention(item, access, id => this.store.read(id, access), id => this.store._raw(id))) return { state: 'pending', reason: 'A current directly sourced admitted user convention is required.' };
    const flow = item.record;
    if (flow.scope.level === 'global') return { state: 'already-global', record: flow };
    const cached = this.store.read(this._reviewId(flow), access);
    if (cached) return { ...JSON.parse(cached.record.body), cached: true };
    const originals = flow.sources.map(ref => this.store.read(ref.id, access).record);
    const originalPins = [pin(flow), ...originals.map(pin)];
    const guard = () => {
      args.signal?.throwIfAborted();
      for (const ref of originalPins) {
        const current = this.store.read(ref.id, access);
        if (!current || current.status !== 'verified' || current.record.version !== ref.version || current.record.hash !== ref.hash) throw new StoneError('WORK_MODE_CHANGED', 'Convention changed during personal-scope review.');
      }
    };
    const saveLocalReview = result => {
      guard();
      this.store.put({ id: this._reviewId(flow), kind: 'E', title: 'Personal convention scope review', body: JSON.stringify(result), scope: flow.scope,
        sources: originalPins, metadata: { view: 'work-mode-scope-review', sourceKind: 'plugin-control', fingerprint: digest(originalPins) } }, access);
      return result;
    };
    // A positive classifier result is insufficient without explicit lasting personal scope in the direct quote.
    const identityBound = [flow, ...originals].some(record => [...(record.metadata.conditions ?? []), ...(record.metadata.contract?.prerequisites ?? [])].some(condition => condition && typeof condition === 'object'
      && /^(?:project|workspace|session|task)(?:\.|$)/u.test(condition.field ?? '') && condition.op !== 'exists')
      || Object.keys(record.metadata.applicability ?? {}).some(key => ['project', 'workspace', 'session', 'task'].includes(key)));
    if (flow.subject !== 'user' || !personalIntent.test(flow.body) || flow.body.length > 6000 || unsafeExcerpt.test(flow.body) || identityBound) {
      return saveLocalReview({ state: 'project-only', classification: 'project', reason: 'No bounded explicit cross-project personal convention, or quote requires more context.' });
    }
    if (typeof review !== 'function') return { state: 'pending', reason: 'Personal-scope review route unavailable.' };
    const result = await review({ flow: { ...pin(flow), title: flow.title, body: flow.body, contract: contractFor(flow) },
      originals: originals.filter(original => original.body.includes(flow.body)).map(original => ({ ...pin(original), quote: flow.body })) });
    guard();
    if (!result || !['personal', 'project', 'uncertain'].includes(result.classification) || !text(result.reason) || result.reason.length > 2000
      || typeof result.quote !== 'string' || typeof result.projectSpecific !== 'boolean' || typeof result.complete !== 'boolean') throw new StoneError('WORK_MODE_REVIEW', 'Malformed personal convention scope review.');
    if (result.classification !== 'personal' || result.quote !== flow.body || result.projectSpecific !== false || result.complete !== true) {
      return saveLocalReview({ state: result.classification === 'project' ? 'project-only' : 'pending', ...result });
    }
    const validFrom = new Date(Math.max(...[flow, ...originals].map(record => Date.parse(record.times.validFrom)))).toISOString();
    const expirations = [flow, ...originals].map(record => record.times.validTo).filter(Boolean);
    const validTo = expirations.length ? new Date(Math.min(...expirations.map(value => Date.parse(value)))).toISOString() : null;
    const validity = { validFrom, ...(validTo ? { validTo } : {}) };
    const globalId = `personal-mode-${digest(pin(flow))}`;
    const existing = this.store.read(globalId, access);
    if (existing) return { state: 'promoted', record: existing.record, cached: true };
    const promoted = this.store._transaction(() => {
      guard();
      const save = (value, action) => { const record = this.store._normalize(value, access); this.store._save(record, action); return record; };
      const receipt = save({ id: `personal-convention-receipt-${digest(originalPins)}`, kind: 'E', title: 'Personal convention scope receipt', body: JSON.stringify(result), scope: { level: 'global' }, times: validity,
        metadata: { view: 'personal-convention-receipt', sourceKind: 'non-independent-audit', excludedFromIndependentSupport: true } }, 'personal-convention-review');
      const source = save({ id: `personal-convention-excerpt-${digest(originalPins)}`, kind: 'E', title: 'Shared personal working convention', body: flow.body, scope: { level: 'global' }, times: validity,
        sources: [pin(receipt)], metadata: { actor: 'user', eventType: 'user/convention-excerpt', sourceKind: 'personal-convention-excerpt-v1', schemaVersion: 1,
          originPins: originalPins, originScope: flow.scope, excerptHash: digest(flow.body), reviewReceipt: pin(receipt),
          boundary: 'Exact deliberately shared personal convention only; originating private project remains inaccessible' } }, 'personal-convention-excerpt');
      const metadata = { role: 'user_work_mode', explicitConvention: true, checkedBy: 'personal-convention-projection-v1', checkedAt: new Date().toISOString(),
        contract: contractFor(flow), personalProjection: { originPins: originalPins, receipt: pin(receipt) },
        workMode: { ...flow.metadata.workMode, id: flow.metadata.workMode?.id ?? flow.id, enabled: true, sourceVersions: [pin(source)] } };
      const record = save({ id: globalId, kind: 'FLOW', title: flow.title, body: flow.body, subject: 'user', status: 'active', scope: { level: 'global' },
        sources: [{ ...pin(source), quote: source.body }], times: { spoken: flow.times.spoken, event: flow.times.event, ...validity }, metadata }, 'personal-convention-promotion');
      if (record.status !== 'active') throw new StoneError('WORK_MODE_PROMOTION', 'Personal convention failed evidence admission.');
      const summary = { state: 'promoted', classification: 'personal', id: record.id, version: record.version };
      save({ id: this._reviewId(flow), kind: 'E', title: 'Personal convention scope review', body: JSON.stringify(summary), scope: flow.scope, sources: originalPins,
        metadata: { view: 'work-mode-scope-review', sourceKind: 'plugin-control', fingerprint: digest(originalPins) } }, 'personal-convention-cache');
      return record;
    });
    return { state: 'promoted', classification: 'personal', record: promoted };
  }

  /** Owner-internal lineage check; exposes no originating private text to a new project. */
  invalidateSources(ids, access, { erase = false } = {}) {
    this.store._assert(access);
    const wanted = new Set(ids), changed = [];
    const rows = this.store.db.prepare("SELECT id FROM records WHERE json_extract(data,'$.metadata.sourceKind')='personal-convention-excerpt-v1' AND status != 'deleted'").all();
    for (const row of rows) {
      const source = this.store._raw(row.id);
      if (!source.metadata.originPins.some(ref => wanted.has(ref.id)) || !erase && source.status === 'revoked') continue;
      const receipt = source.metadata.reviewReceipt && this.store._raw(source.metadata.reviewReceipt.id);
      if (erase) changed.push(...this.store.erase(receipt && receipt.status !== 'deleted' ? receipt.id : source.id, receipt && receipt.status !== 'deleted' ? receipt.version : source.version, access).erasedIds);
      else { this.store.retract(source.id, source.version, 'Originating convention changed or access was withdrawn', access); changed.push(source.id); }
    }
    return { changed };
  }

  /** Revoking source-scope sharing also revokes its deliberate personal excerpt. */
  invalidateScope(scope, access, options = {}) {
    this.store._assert(access);
    const axes = ['project', 'workspace', 'session', 'task'].filter(axis => text(scope?.[axis]));
    if (!axes.length) return { changed: [] };
    // An excerpt stores the originating record's scope, which may be narrower than the
    // revoked scope (a project-level flow records only `project`). Comparing every
    // revoked axis would then never match and silently keep the excerpt reusable.
    const matchesRevoked = originScope => {
      const stored = ['project', 'workspace', 'session', 'task'].filter(axis => text(originScope?.[axis]));
      return stored.length > 0 && stored.every(axis => originScope[axis] === scope[axis]);
    };
    const ids = this.store.db.prepare("SELECT id FROM records WHERE json_extract(data,'$.metadata.sourceKind')='personal-convention-excerpt-v1' AND status NOT IN ('revoked','deleted')").all()
      .map(row => this.store._raw(row.id)).filter(source => matchesRevoked(source.metadata.originScope))
      .flatMap(source => source.metadata.originPins.map(ref => ref.id));
    return this.invalidateSources(ids, access, options);
  }

  disable(args, access) {
    const item = this.store.read(args.id, access);
    if (!item || item.record.metadata?.role !== 'user_work_mode') throw new StoneError('NOT_FOUND', 'Work mode unavailable.');
    if (args.expectedVersion !== item.record.version) throw new StoneError('VERSION_CONFLICT', 'Work mode changed.');
    return this.store.revise(item.record.id, item.record.version, { metadata: { ...item.record.metadata,
      workMode: { ...item.record.metadata.workMode, enabled: args.enabled === true } } }, access);
  }

  _pool(access) {
    const items = [], pages = []; let cursor;
    for (let pageIndex = 0; pageIndex < this.options.maxPages; pageIndex++) {
      const page = this.list({ cursor }, access); items.push(...page.items); pages.push(page.coverage); cursor = page.nextCursor;
      if (!cursor) break;
    }
    return { items, coverage: { complete: !cursor, nextCursor: cursor ?? null, pages, candidateCount: items.length,
      instruction: cursor ? 'Unscanned work modes remain unknown; continue the supplied cursor before assuming absence.' : undefined } };
  }

  _bindingId(access, intent) { return `work-mode-binding-${digest([access.owner, access.domain, access.mode ?? 'real', access.session, access.task, intent.taskKey])}`; }

  _bound(access, intent, items = []) {
    if (!access.session || intent.suppressed) return null;
    const item = this.store.read(this._bindingId(access, intent), access);
    if (!item || item.status !== 'verified') return null;
    let saved; try { saved = JSON.parse(item.record.body); } catch { return null; }
    if (saved.taskKey !== intent.taskKey) return null;
    const mode = this.store.read(saved.mode.id, access);
    if (!mode || mode.record.version !== saved.mode.version || mode.record.hash !== saved.mode.hash) return null;
    // A binding cannot overrule a new explicit choice, even within the same task.
    if (items.some(candidate => candidate.record.id !== mode.record.id && namedMode(candidate.record, intent.latestUserText))) return null;
    if (intent.stage && saved.stage && intent.stage !== saved.stage) return null;
    const merged = new Map((saved.exceptions ?? []).map(value => [value.kind, value]));
    for (const value of intent.exceptions ?? []) {
      if (value?.lifted) merged.delete(value.kind);
      else merged.set(value.kind, value);
    }
    const exceptions = [...merged.values()];
    const resolved = selectWorkModes([mode], access, { intent: { ...intent, exceptions }, reader: id => this.store.read(id, access), originReader: id => this.store._raw(id), semanticIds: [mode.record.id] });
    if (!resolved.selected.length) return null;
    return { ...resolved, binding: { ...pin(item.record), mode: saved.mode, taskKey: saved.taskKey }, basis: 'current-version-task-binding' };
  }

  bind(result, access) {
    if (result.status !== 'selected' || result.selected.length !== 1 || !access.session) return result;
    const mode = result.selected[0].record, intent = result.intent;
    const id = this._bindingId(access, intent), previous = this.store.read(id, access)?.record;
    const body = JSON.stringify({ schemaVersion: 1, taskKey: intent.taskKey, mode: pin(mode), stage: intent.stage,
      exceptions: result.exceptions ?? [], authorization: 'Task interpretation only; no permission for external actions' });
    if (previous?.body === body) return { ...result, binding: pin(previous) };
    const scope = access.task ? { level: 'task', project: access.project, workspace: access.workspace, task: access.task }
      : { level: 'session', project: access.project, workspace: access.workspace, session: access.session };
    if (!scope.project || !scope.workspace) return result;
    const value = { kind: 'E', title: 'Task work-mode binding', body, scope, sources: [pin(mode)], dependencies: [pin(mode)],
      metadata: { view: 'work-mode-binding', sourceKind: 'plugin-control', taskKey: intent.taskKey } };
    const record = previous ? this.store.revise(id, previous.version, value, access) : this.store.put({ ...value, id }, access);
    return { ...result, binding: pin(record) };
  }

  resolveLocal(request = {}, access) {
    request.signal?.throwIfAborted();
    const intent = buildWorkModeIntent(request, access);
    if (intent.suppressed) return { status: 'suppressed', selected: [], intent, exceptions: intent.exceptions, coverage: { complete: true } };
    const pool = this._pool(access);
    const bound = this._bound(access, intent, pool.items);
    if (bound) return { ...bound, coverage: { ...pool.coverage, bindingOnly: true } };
    let result = selectWorkModes(pool.items, access, { intent, reader: id => this.store.read(id, access), originReader: id => this.store._raw(id) });
    if (!pool.coverage.complete && !result.selected.some(item => item.workModeSelection.basis === 'explicit-name')) result = { ...result, status: 'incomplete', selected: [] };
    return { ...result, coverage: pool.coverage };
  }

  async resolve(request = {}, access, { relate } = {}) {
    let result = this.resolveLocal(request, access);
    // Relevance search may find missing candidates; it cannot resolve an
    // already established choice between distinct applicable conventions.
    const establishedChoice = result.status === 'ambiguous' && result.intent.deictic && result.intent.stage
      && result.eligible.filter(item => item.workModeSelection.basis === 'task-stage').length > 1;
    if (['selected', 'suppressed', 'incomplete'].includes(result.status) || establishedChoice) return this.bind(result, access);
    if (request.semanticEnabled === false || typeof relate !== 'function' || !result.intent.query.trim()) return result;
    const pool = this._pool(access);
    // One bounded semantic call only; the relevance model cannot issue an admission or authority grant.
    const eligible = pool.items.filter(item => currentUserConvention(item, access, id => this.store.read(id, access), id => this.store._raw(id)) && item.record.metadata.workMode?.enabled !== false);
    const candidates = eligible.slice(0, this.options.candidateLimit);
    const truncatedCatalog = eligible.length > candidates.length;
    if (!candidates.length) return result;
    const readSet = candidates.map(item => pin(item.record));
    const response = await relate({ query: result.intent.query, records: candidates.map(item => ({ ...item.record, body: item.record.body.slice(0, 1600) })), limit: 2, signal: request.signal });
    request.signal?.throwIfAborted();
    // A foreground caller can decline optional inference and keep the local result.
    if (response === undefined) return result;
    if (!response || !Array.isArray(response.matches) || response.matches.length > 2 || response.matches.some(match => !readSet.some(ref => ref.id === match.id))) throw new StoneError('WORK_MODE_RESPONSE', 'Semantic work-mode result escaped the candidate set.');
    for (const ref of readSet) { const current = this.store.read(ref.id, access); if (!current || current.status !== 'verified' || current.record.version !== ref.version || current.record.hash !== ref.hash) throw new StoneError('WORK_MODE_CHANGED', 'Work-mode source changed during interpretation.'); }
    const ids = response.matches.map(match => match.id);
    result = selectWorkModes(candidates.filter(item => ids.includes(item.record.id)), access, { intent: result.intent, semanticIds: ids, reader: id => this.store.read(id, access), originReader: id => this.store._raw(id) });
    if (ids.length > 1) result = { ...result, status: 'ambiguous', selected: [], candidates: readSet.filter(ref => ids.includes(ref.id)), clarification: '有多套工作方式与当前语境相关，本次采用哪一套？' };
    const coverage = truncatedCatalog ? { ...pool.coverage, complete: false, reason: 'semantic-candidate-limit',
      semanticCandidateCount: candidates.length, eligibleCount: eligible.length,
      instruction: 'Unexamined semantic candidates remain unknown; narrow the task context or increase the bounded candidate limit before assuming absence or uniqueness.' } : pool.coverage;
    if (!coverage.complete) result = { ...result, status: 'incomplete', selected: [], clarification: undefined };
    return this.bind({ ...result, coverage, semantic: { candidateOnly: true, matches: response.matches, truncatedCatalog } }, access);
  }

  dispatch(operation, args, access) {
    if (operation === 'define') return this.define(args, access);
    if (operation === 'discover') return this.discover(args, access);
    if (operation === 'list') return this.list(args, access);
    if (operation === 'disable') return this.disable(args, access);
    if (operation === 'resolve') return this.resolveLocal(args, access);
    throw new StoneError('INVALID_INPUT', `Unknown work-mode operation: ${operation}`);
  }
}
