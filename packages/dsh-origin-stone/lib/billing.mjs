/** Prices are immutable observations supplied by the owner, never model instructions. */
const amount = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e9;
const label = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 200 && !/[\x00-\x1f]/u.test(value);
export function validatePrice(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('价格必须是对象');
  if (!label(value.provider) || !label(value.model) || !label(value.source)) throw new TypeError('请填写提供方、模型和价格来源');
  if (!['CNY', 'USD'].includes(value.currency) || !['metered', 'subscription'].includes(value.billingMode)) throw new TypeError('请选择币种和计费方式');
  for (const key of ['input', 'cacheRead', 'cacheWrite', 'output']) if (!amount(value[key])) throw new TypeError('四项单价必须为非负数，单位为每百万 token');
  const multiplier = value.multiplier === undefined ? 1 : value.multiplier;
  if (!amount(multiplier)) throw new TypeError('中转倍率必须为非负有限数');
  const baseRates = Object.fromEntries(['input', 'cacheRead', 'cacheWrite', 'output'].map(key => [key, value[key]]));
  const rates = Object.fromEntries(Object.entries(baseRates).map(([key, rate]) => [key, Number((rate * multiplier).toPrecision(15))]));
  if (!Object.values(rates).every(amount)) throw new TypeError('倍率折算后的单价超出范围');
  if (value.currency === 'USD' && (!(value.fxCny > 0) || !amount(value.fxCny) || !/^\d{4}-\d{2}-\d{2}$/u.test(value.fxDate) || !Number.isFinite(Date.parse(value.fxDate)))) throw new TypeError('美元报价需要人民币汇率和日期');
  return { provider: value.provider.trim(), model: value.model.trim(), source: value.source.trim(), currency: value.currency,
    billingMode: value.billingMode, ...rates,
    ...(value.multiplier !== undefined ? { multiplier, baseRates } : {}),
    fxCny: value.currency === 'CNY' ? 1 : value.fxCny, fxDate: value.currency === 'CNY' ? null : value.fxDate };
}
const count = value => Number.isSafeInteger(value) && value >= 0;
/** rc.1 inputTokens excludes both cache buckets; reasoning is already part of output. */
export function billUsage(usage, price) {
  if (!price) return null;
  const valid = usage && ['inputTokens', 'outputTokens', 'totalTokens'].every(key => count(usage[key]))
    && ['cacheReadTokens', 'cacheWriteTokens', 'reasoningTokens'].every(key => usage[key] === undefined || count(usage[key]));
  const sum = (usage?.inputTokens ?? 0) + (usage?.cacheReadTokens ?? 0) + (usage?.cacheWriteTokens ?? 0) + (usage?.outputTokens ?? 0);
  const complete = !!valid && sum === usage.totalTokens && (!count(usage.reasoningTokens) || usage.reasoningTokens <= usage.outputTokens)
    && ['cacheReadTokens', 'cacheWriteTokens'].every(key => usage[key] === undefined || count(usage[key]));
  if (!complete) return { complete: false, cny: null, inputCny: null, inputTokens: null, equivalent: price.billingMode === 'subscription', priceId: price.id };
  const factor = price.fxCny / 1e6;
  const inputCny = (usage.inputTokens * price.input + (usage.cacheReadTokens ?? 0) * price.cacheRead + (usage.cacheWriteTokens ?? 0) * price.cacheWrite) * factor;
  const cny = inputCny + usage.outputTokens * price.output * factor;
  if (!Number.isFinite(cny)) return null;
  return { complete: true, cny, inputCny, inputTokens: usage.inputTokens + (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0),
    equivalent: price.billingMode === 'subscription', priceId: price.id };
}

/** Same observed request trajectory; the uncompressed cache behavior is counterfactual. */
export function savingsRange(sample) {
  if (sample.usageComplete === false) return null;
  if (sample.beforeTokens === null || sample.beforeTokens === undefined || !(sample.afterTokens > 0)) return null;
  if (sample.beforeTokens === sample.afterTokens) return { low: 0, high: 0 };
  const billed = billUsage(sample.usage, sample.price);
  if (!billed?.complete) return null;
  const before = sample.beforeTokens / sample.afterTokens * billed.inputTokens;
  const rates = [sample.price.input, sample.price.cacheRead, sample.price.cacheWrite].map(rate => rate * sample.price.fxCny / 1e6);
  return { low: before * Math.min(...rates) - billed.inputCny, high: before * Math.max(...rates) - billed.inputCny };
}
