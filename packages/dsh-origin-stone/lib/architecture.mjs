// Static responsibility map; runtime highlights come only from scoped activity receipts.
export const ARCHITECTURE_VERSION = 2;
const group = (id, title, lane) => ({ id, title, lane });
export const ARCHITECTURE_GROUPS = Object.freeze([
  group('boundary', '身份与权限', 'shared'), group('evidence', '原文与存储', 'memory'),
  group('memory', '记忆维护', 'memory'), group('context', '上下文管理', 'context'),
  group('quality', '任务与验证', 'shared'), group('operations', '用量与界面', 'shared'),
]);
const node = (id, groupId, title, technical, description) => ({ id, group: groupId, title, technical, description });
export const ARCHITECTURE_NODES = Object.freeze([
  node('identity', 'boundary', '认清会话', 'Trusted session identity', '身份来自宿主会话，不接受模型自填。'),
  node('project', 'boundary', '定位项目', 'Project / workspace binding', '区分逻辑项目、工作区、分支与路径别名。'),
  node('permission', 'boundary', '核对可读范围', 'Scope / grants', '所有检索和回读都经过现行授权；撤回即时重查。'),
  node('ownership', 'boundary', '压缩负责人', 'Context ownership epoch', '上下文只由当前代次的一个负责人管理。'),
  node('capture', 'evidence', '保存可见记录', 'Capture / normalization', '仅采集获准的可见消息与工具结果，不收隐藏推理。'),
  node('archive', 'evidence', '原件与分块', 'Original archive / coverage', '保存可回读的原文，明确完整、缺失和超限状态。'),
  node('store', 'evidence', '事务存储', 'SQLite evidence store', '保存来源、修订和提交历史；失败不伪装成功。'),
  node('index', 'evidence', '检索目录', 'Lexical / rebuildable index', '索引是派生视图，可由原件重建。'),
  node('source-check', 'evidence', '核对来源版本', 'Provenance / dependencies', '复验来源版本、哈希、支持组与依赖。'),
  node('retention', 'evidence', '更正与删除', 'Revision / retention / erase', '更正、撤回与删除传播到受影响内容。'),
  node('memory-schedule', 'memory', '安排后台整理', 'MemoryScheduler', '前台优先；有新证据且预算允许才进行维护。'),
  node('read-demand', 'memory', '登记已验证回读', 'MemoryScheduler.noteRead', '记下本任务回读的原文版本，后台筛选可整理来源时提高优先级。'),
  node('extract', 'memory', '提取候选', 'Semantic extraction', '从原文提出有出处的事实、约定和经验候选。'),
  node('candidate', 'memory', '保存待复核项', 'Candidate records', '尚未采纳的内容不冒充已确认规则。'),
  node('review', 'memory', '复核与纠错', 'Independent review / publication', '核对引用、条件与新版本后发布；迟到结果不覆盖。'),
  node('knowledge', 'memory', '当前有效知识', 'Adopted knowledge', '维护条件、有效时间、替代和撤回关系。'),
  node('organize', 'memory', '整理主题目录', 'KnowledgeOrganization', '将已采用知识组织成可重建的导航。'),
  node('associate', 'memory', '寻找有关线索', 'Association candidates', '关联是候选线索，不自动产生支持或权限。'),
  node('rules', 'memory', '应用提炼规则', 'Declarative memory rules', '处理明确条件的规则，不运行任意代码。'),
  node('search', 'memory', '查找相关证据', 'Scoped recall / ranking', '在可读范围内按项目、时间、条件和问题找候选。'),
  node('context-pack', 'context', '准备本轮参考', 'ContextService work package', '只提供必要证据，按来源与可见范围去重。'),
  node('wire-view', 'context', '投影模型可见日志', 'RequestEfficiency', '核对归档后折叠连续重复行，或对成功返回的结构化日志保留诊断及精确回读定位。'),
  node('budget', 'context', '检查窗口余量', 'Request budget / token meter', '区分字节上界、Token估算和实际模型用量。'),
  node('context-select', 'context', '选择可收起区间', 'Candidate selection', '保护当前约束、未完成操作和工具配对。'),
  node('summary', 'context', '准备接班摘要', 'Source-pinned summarization', '根据固定来源快照生成候选摘要，保留活动尾部。'),
  node('coverage', 'context', '检查覆盖与约束', 'Coverage / mandatory checks', '核对覆盖、准确值、必留项和来源是否仍有效。'),
  node('prepare', 'context', '登记准备事务', 'Prepared context block', '先持久化意向，不把未提交候选当当前表面。'),
  node('compact', 'context', '提交上下文切换', 'Native compaction transaction', '按宿主协议切换，记录前缀变化与重建成本。'),
  node('fold', 'context', '分层折叠', 'Resident block folding', '折叠已提交块；旧节点替换仍可能影响前缀缓存。'),
  node('checkpoint', 'context', '保存接续位置', 'Checkpoint / generation', '保存覆盖范围、任务代次和后续增量入口。'),
  node('original-read', 'context', '按需回读原件', 'Exact paged recovery', '缺少细节时回读原文，不从摘要猜准确值。'),
  node('restore', 'context', '恢复并接上增量', 'Restore / reconcile', '复验后接回检查点与增量，不重放历史副作用。'),
  node('model', 'operations', '辅助模型处理', 'Auxiliary provider call', '独立模型请求有预算、取消和用量回执。'),
  node('task', 'quality', '任务与硬约束', 'Task state / binding', '目标、决定、未决、失败和结果证据分别保存。'),
  node('delivery', 'quality', '核查回答依据', 'Delivery alignment', '有界检查答案是否符合当前要求与可读证据。'),
  node('outcome', 'quality', '记录真实结果', 'Outcome / utility', '使用、成功、失败与因果贡献分开。'),
  node('learning', 'quality', '评估经验复用', 'Learning / selection', '根据适用条件和已审查结果决定是否复用。'),
  node('evaluation', 'quality', '隔离对照实验', 'Evaluation / replay', '合成机制与真实模型效果分列，不自动晋升。'),
  node('ledger', 'operations', '完整用量账本', 'UsageLedger / prices', '主辅、缓存读写、失败、缺测和价格版本独立记账。'),
  node('accounting', 'operations', '缓存与费用报告', 'ContextAccounting', '实际用量、反事实估算和完整度不能混为一谈。'),
  node('settings', 'operations', '设置与显示', 'Owner settings / lazy UI', '按需挂载界面，显示模式不更改操作权限。'),
]);
const edgePairs = [
  ['identity','project'],['project','permission'],['permission','capture'],['permission','search'],['ownership','budget'],
  ['capture','archive'],['archive','store'],['store','index'],['store','source-check'],['source-check','retention'],
  ['capture','memory-schedule'],['original-read','read-demand'],['read-demand','memory-schedule'],
  ['archive','wire-view'],['context-pack','wire-view'],['wire-view','budget'],
  ['memory-schedule','extract'],['extract','candidate'],['candidate','review'],
  ['review','source-check'],['review','knowledge'],['knowledge','organize'],['organize','index'],['knowledge','associate'],
  ['rules','extract'],['index','search'],['search','source-check'],['source-check','context-pack'],
  ['task','context-pack'],['context-pack','budget'],['budget','context-select'],['context-select','summary'],
  ['summary','model'],['model','coverage'],['summary','coverage'],['coverage','prepare'],['prepare','compact'],
  ['compact','checkpoint'],['checkpoint','fold'],['checkpoint','original-read'],['original-read','source-check'],
  ['checkpoint','restore'],['restore','context-pack'],['context-pack','delivery'],['delivery','source-check'],
  ['task','outcome'],['outcome','learning'],['learning','evaluation'],['evaluation','knowledge'],
  ['model','ledger'],['compact','ledger'],['ledger','accounting'],['settings','memory-schedule'],['settings','ownership'],
];
export const ARCHITECTURE_EDGES = Object.freeze(edgePairs.map(([from,to]) => ({ id: `${from}:${to}`, from, to })));
const nodeIds = new Set(ARCHITECTURE_NODES.map(value => value.id));
const edgeIds = new Set(ARCHITECTURE_EDGES.map(value => value.id));
export const ACTIVITY_COMPONENTS = Object.freeze({
  memory:'memory-schedule',capture:'capture',extract:'extract',context:'context-pack',recall:'search',
  checkpoint:'checkpoint',compress:'compact',restore:'restore',delivery:'delivery',model:'model',settings:'settings',
  task:'task',propose:'candidate',revise:'knowledge',approve:'review',retract:'retention',erase:'retention',correct:'retention',
  retention:'retention',recover:'store',replay:'evaluation',experiment:'evaluation',evaluation:'evaluation',
  outcome:'outcome',rules:'rules',scope:'permission',associate:'associate',
});
const contextNodes = new Set(ARCHITECTURE_NODES.filter(value => value.group === 'context').map(value => value.id));
/** Accept only fixed public responsibility identifiers; never accept arbitrary text or paths. */
export function architectureStage(value) { return typeof value === 'string' && nodeIds.has(value) ? value : null; }
/** A trace is diagnostic metadata, not evidence that unobserved components ran. */
export function architectureActivity(action, input = {}) {
  const component = architectureStage(input.component) ?? ACTIVITY_COMPONENTS[action] ?? null;
  if (!component) return {};
  const flow = ['memory','context'].includes(input.flow) ? input.flow : contextNodes.has(component) || ['compress','restore','checkpoint'].includes(action) ? 'context' : 'memory';
  const path = Array.isArray(input.path) ? input.path.filter(value => architectureStage(value)).slice(-24) : [component];
  return { component, flow, path: path.length ? path : [component] };
}
/** Read-only current responsibility map. Large UI diagrams can request it only when opened. */
export function architectureTopology() {
  return structuredClone({ version: ARCHITECTURE_VERSION, groups: ARCHITECTURE_GROUPS, nodes: ARCHITECTURE_NODES, edges: ARCHITECTURE_EDGES,
    boundary: 'Responsibility map; only scoped activity receipts prove execution. Unobserved blocks remain unlit.' });
}
/** Project current receipts to graph metadata, keeping simultaneous memory/context identities separate. */
export function projectArchitectureActivity(events = []) {
  const nodes = new Map(), edges = new Map();
  for (const event of Array.isArray(events) ? events : []) {
    if (!['running','succeeded','failed','cancelled','unknown'].includes(event?.status)) continue;
    const trace = architectureActivity(event.action, event);
    if (!trace.component || typeof event.id !== 'string') continue;
    const entry = { activityId: event.id, flow: trace.flow, status: event.status, at: event.at };
    const values = nodes.get(trace.component) ?? []; values.push(entry); nodes.set(trace.component, values);
    // An edge is highlighted only when both stages were explicitly recorded in this receipt's path.
    for (let i = 1; i < trace.path.length; i++) {
      const id = `${trace.path[i-1]}:${trace.path[i]}`;
      if (!edgeIds.has(id)) continue;
      const rows = edges.get(id) ?? []; rows.push(entry); edges.set(id, rows);
    }
  }
  return { nodes: Object.fromEntries(nodes), edges: Object.fromEntries(edges) };
}
