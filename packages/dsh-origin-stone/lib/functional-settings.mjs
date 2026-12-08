import { CONTEXT_PRESETS, FEATURE_DEFAULTS } from './feature-defaults.mjs';

// One owner-facing contract for persistence, validation and the settings form.
// Storage identity, API limits and credentials remain deployment controls.
const number = (key, label, min, max, unit, help = '', step = 1) => ({ key, label, type: 'number', min, max, step, unit, help });
export const FUNCTIONAL_GROUPS = [
  { id: 'compression', title: '压缩参数', help: '材料长度按 UTF-8 字节估计，不是提供方计费 token。切换档位会重置本组的八项档位参数。', fields: [
    number('contextThresholdRatio', '窗口压力比例', .3, .95, '比例', '输入、输出预留与安全余量达到此比例时准备整理。', .01),
    number('contextGrowthTokens', '整理提示门槛', 1024, 1000000, '字节估计'),
    number('contextFallbackTokens', '自动整理门槛', 1024, 2000000, '字节估计'),
    number('contextRearmTokens', '再次整理的新增材料', 0, 2000000, '字节估计'),
    number('contextSliceTokens', '单次整理材料', 1024, 128000, '字节估计'),
    number('contextRetainMessages', '最近消息保留数', 1, 32, '条'),
    number('contextWorksetMessages', '近期工作集消息数', 0, 16, '条'),
    number('contextNudgeIntervalSteps', '整理提示间隔', 1, 100, '步'),
  ] },
  { id: 'context-limits', title: '上下文与摘要预算', help: '压缩校验并保存完成后继续主任务。主任务本身最多等待「主任务摘要等待上限」（默认 3000 毫秒），超时即把摘要顺延到下一个安全步骤，原文保留；其余预算是摘要调用的后台总预算，不额外阻塞主任务。', fields: [
    { ...number('contextWindow', '上下文窗口上限', 4096, 10000000, 'token', '留空跟随当前模型，不会放大模型自身窗口。'), nullable: true },
    number('outputReserve', '备用输出预留', 256, 1000000, 'token', '宿主请求没有输出上限时使用。'),
    number('safetyReserve', '窗口安全余量', 256, 1000000, 'token'),
    number('contextNewMaterialTokens', '下一步材料预留', 0, 32768, 'token'),
    number('contextSummaryTokens', '单次摘要输出上限', 256, 8192, 'token'),
    number('contextChunkTokens', '摘要分段输入', 1024, 32768, '字节估计'),
    number('contextMaxSummaryCalls', '每次整理摘要调用上限', 1, 32, '次'),
    number('contextAdaptiveWaitMs', '自动摘要等待预算', 100, 120000, '毫秒', '摘要调用的后台总预算：在此期间没有完成就保留原文并降级；它不延长主任务的等待，主任务只等「主任务摘要等待上限」。'),
    number('contextHotPathMs', '主任务摘要等待上限', 0, 45000, '毫秒', '主任务最多等待摘要 3 秒；超时即记为推迟（deferred），原文保留并在下一个安全步骤重试，不当作失败。0 表示完全不等待，摘要直接排到下一个安全步骤。'),
    number('contextReadTokens', '压缩原文回读预算', 512, 16000, '字节估计'),
    number('contextCooldownMs', '整理冷却时间', 0, 300000, '毫秒'),
    number('contextMaxFailures', '连续失败暂停次数', 1, 10, '次'),
    number('contextMinShrinkTokens', '最小缩减量', 0, 8192, '输入估计'),
    number('contextCandidateTtlMs', '整理候选有效期', 1000, 300000, '毫秒'),
  ] },
  { id: 'folding', title: '分层折叠预算', help: '只在手动参数模式下使用；一级预算不能超过常驻预算。卡片折叠不依赖这些预算：相邻卡片按净收益门槛自行折叠。', fields: [
    number('contextResidentTokens', '常驻材料预算', 4096, 2000000, '字节估计'),
    number('contextTier1Tokens', '一级材料预算', 4096, 1000000, '字节估计'),
    number('contextMinFoldTokens', '最小折叠材料', 1024, 500000, '字节估计'),
    number('contextFoldRatio', '折叠比例', .1, .9, '比例', '', .01),
  ] },
  // These stay visible in 自动自适应 too: unlike the tiered budgets above they are read
  // on every fold decision, including the adaptive policy's own.
  { id: 'cardFolding', title: '卡片折叠与常驻尾部', help: '已折叠的卡片会再次被当作可折叠的块：相邻卡片合并成指针卡，原文未删除、可按块 ID 精确回读。关闭开关或调大净收益下限即可回到只按预算折叠。', fields: [
    number('contextFoldGainFloorTokens', '折叠净收益下限', 0, 8192, '字节估计', '「被折原文 − 折叠卡」小于此值就不折；卡是指针，收益不够时不值得改动前缀。'),
    number('contextFoldCardBudgetTokens', '单卡驻留预算', 256, 65536, '字节估计', '折叠卡是指针，超出此预算就重渲染成更小的指针卡，即使它没有相邻卡可折。'),
    number('contextMaxFoldBlocks', '单次折叠块数上限', 2, 1000, '块'),
    number('contextFoldFloorTokens', '折叠下限', 0, 1000000, '字节估计', '折叠卡自身的下限，不是净收益门槛。'),
    number('contextFoldMaxCardTokens', '折叠卡上限', 0, 16000, '字节估计', '0 表示沿用「一级预算 × 0.6」的旧推导。'),
    number('contextRetainToolRounds', '常驻工具轮保留数', -1, 64, '轮', '−1 = 跟随档位（默认，最近工作集保持常驻）；0 = 最近工具轮不常驻，原文未删除、按块 ID 精确回读（跑分更省，但原生长摘要在这些场景不再触发）；正数 = 显式指定保留轮数。'),
    number('contextMaxResidentToolTokens', '常驻工具输出正文上限', 0, 200000, '字节估计', '常驻位置不变、只收紧正文：超过上限的工具输出在**原座位**渲染成指针卡（头部 + 报错/堆栈关键行 + 尾部 + 精确回读定位），原文一字未删，`context_read` 按块 ID 仍能取回逐字节相同的全文。实测取舍：开启后 `edits` 计费稳定下降（两种子各 −13.6 万），但 `failures` 不稳定（holdout 变好、dev 明显变差，因为正文变小会触发更多折叠与改写），故默认 0 = 不设限；只有在你的会话以编辑类为主时才建议开启。'),
  ] },
  { id: 'memory', title: '记忆与后台整理预算', help: '每天按项目累计，UTC 零点重置。调用、材料和时间采用保守预留，调大上限可能增加模型消耗。', fields: [
    number('maxContextTokens', '自动召回材料预算', 256, 16000, '字节估计', '包含说明、来源和正文，不是计费 token。'),
    number('extractionTokens', '记忆提炼输出上限', 256, 8192, 'token'),
    number('extractionMaxRecords', '每批提炼原文上限', 1, 30, '条'),
    number('maintenanceIdleMs', '空闲后开始整理', 100, 60000, '毫秒'),
    number('maintenanceDailyCalls', '每天后台调用上限', 1, 256, '次／项目'),
    number('maintenanceDailyTokens', '每天后台材料预留上限', 10000, 10000000, '估计量／项目'),
    number('maintenanceDailyMillis', '每天后台时间预留上限', 15000, 3600000, '毫秒／项目'),
  ] },
  { id: 'delivery', title: '交付核查参数', help: '核查有来源与次数限制；开启不代表回答已获事实认证。', fields: [
    number('deliveryMaxCorrections', '最多自动修订次数', 0, 2, '次', '0 表示只核查和报告未解决项。'),
    number('deliveryCheckTokens', '核查输出上限', 256, 8192, 'token'),
    number('deliveryTimeoutMs', '辅助调用截止时间', 50, 120000, '毫秒', '提炼、复核等辅助调用也使用此截止时间。'),
  ] },
];
export const FUNCTIONAL_SWITCHES = ['autoContext', 'extraction', 'deliveryCheck', 'auxiliaryCallsEnabled', 'contextV2', 'contextFoldAdjacentCards', 'observeRequestPrefixes', 'memoryConsolidationEnabled', 'privacyVaultEnabled'];
export const FUNCTIONAL_KEYS = [...FUNCTIONAL_SWITCHES, 'contextAutomation', 'contextPreset', 'cacheAdmissionMode', ...FUNCTIONAL_GROUPS.flatMap(g => g.fields.map(f => f.key))];
export function functionalDefaults(options = {}) {
  const contextPreset = options.contextPreset ?? 'cache-first';
  if (!Object.hasOwn(CONTEXT_PRESETS, contextPreset)) throw new TypeError('请选择有效的压缩档位');
  const defaults = { ...FEATURE_DEFAULTS, ...CONTEXT_PRESETS[contextPreset], contextPreset };
  return Object.fromEntries(FUNCTIONAL_KEYS.map(key => [key,
    key === 'maxContextTokens' ? options.maxContextTokens ?? options.recallTokens ?? 3000
      : options[key] ?? (key === 'contextWindow' ? null : defaults[key])
  ]));
}

export function patchFunctionalSettings(values, args) {
  const next = { ...values };
  if (args.contextAutomation !== undefined) {
    if (!['adaptive', 'manual'].includes(args.contextAutomation)) throw new TypeError('请选择自动自适应或手动参数');
    next.contextAutomation = args.contextAutomation;
  }
  if (args.contextPreset !== undefined) {
    if (!Object.hasOwn(CONTEXT_PRESETS, args.contextPreset)) throw new TypeError('请选择有效的压缩档位');
    Object.assign(next, CONTEXT_PRESETS[args.contextPreset]);
    next.contextPreset = args.contextPreset;
  }
  if (args.cacheAdmissionMode !== undefined) {
    if (!['observe', 'enforce'].includes(args.cacheAdmissionMode)) throw new TypeError('请选择有效的缓存约束方式');
    next.cacheAdmissionMode = args.cacheAdmissionMode;
  }
  for (const key of FUNCTIONAL_SWITCHES) if (args[key] !== undefined) {
    if (typeof args[key] !== 'boolean') throw new TypeError(`${key} 必须是开关值`);
    next[key] = args[key];
  }
  for (const field of FUNCTIONAL_GROUPS.flatMap(g => g.fields)) if (args[field.key] !== undefined) {
    const value = args[field.key];
    if (field.nullable && value === null) { next[field.key] = null; continue; }
    if (typeof value !== 'number' || !Number.isFinite(value) || (field.step === 1 && !Number.isSafeInteger(value)) || value < field.min || value > field.max)
      throw new TypeError(`${field.label}须为 ${field.min}–${field.max} 之间的${field.step === 1 ? '整数' : '数值'}`);
    next[field.key] = value;
  }
  if (next.contextFallbackTokens < next.contextGrowthTokens) throw new RangeError('自动整理门槛不能低于整理提示门槛');
  if (next.contextRearmTokens >= next.contextFallbackTokens) throw new RangeError('再次整理的新增材料须小于自动整理门槛');
  if (next.contextTier1Tokens > next.contextResidentTokens) throw new RangeError('一级材料预算不能超过常驻材料预算');
  if (next.contextWindow != null && next.outputReserve + next.safetyReserve >= next.contextWindow)
    throw new RangeError('备用输出预留与安全余量之和须小于窗口上限');
  return next;
}

export const functionalSchema = () => ({ groups: FUNCTIONAL_GROUPS, presets: [
  { value: 'cache-first', label: '缓存优先', help: '较晚整理，保留更长的历史前缀。' },
  { value: 'balanced', label: '均衡', help: '采用中等整理门槛；这是固定档位，不是自适应综合策略。' },
  { value: 'aggressive', label: '积极压缩', help: '较早整理，保留较少近期消息，可能增加摘要和缓存重建。' },
].map(preset => ({ ...preset, values: { ...CONTEXT_PRESETS[preset.value] } })) });
