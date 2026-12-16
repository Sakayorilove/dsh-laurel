import { readFileSync } from 'node:fs';
import { validatePrice } from './billing.mjs';

export const deepseekPrices = JSON.parse(readFileSync(new URL('./data/deepseek-price-templates.json', import.meta.url), 'utf8'));

/** All dates use Beijing time, regardless of the computer's local timezone. */
export function pricePeriod(schedule, at) {
  const time = typeof at === 'number' ? at : Date.parse(at);
  if (!Number.isFinite(time) || schedule?.kind !== 'deepseek-beijing-v1') return null;
  const local = new Date(time + 8 * 3600_000);
  if (!Number.isFinite(+local)) return null;
  const localDate = local.toISOString().slice(0, 10);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes(), weekday = local.getUTCDay();
  const calendar = schedule.calendars.find(row => row.year === local.getUTCFullYear());
  const inWindow = schedule.peakWindows.some(([start, end]) => minute >= start && minute < end);
  // Weekends stay off-peak even on compensatory working days: the official rule says Mon–Fri.
  if (weekday !== 0 && weekday !== 6 && inWindow && !calendar) return null;
  const holiday = calendar?.offDays.includes(localDate) ?? false;
  const band = weekday !== 0 && weekday !== 6 && inWindow && !holiday ? 'peak' : 'off-peak';
  return { band, pricedAt: new Date(time).toISOString(), timeZone: 'Asia/Shanghai', localDate,
    localTime: local.toISOString().slice(11, 19), holiday, calendarVersion: schedule.calendarVersion,
    calendarSource: calendar?.sourceUrl ?? null };
}

/** Resolve once at transport start. Reports consume the resulting immutable snapshot. */
export function resolveScheduledPrice(price, at) {
  const schedule = price.template?.schedule;
  if (!schedule) return price;
  const period = pricePeriod(schedule, at);
  if (!period) return null;
  const rates = schedule.rates[period.band];
  const resolved = validatePrice({ ...price, ...rates, multiplier: price.multiplier ?? 1 });
  return { ...price, ...resolved, pricePeriod: period };
}

/** Upgrade saved fixed-band official templates for new calls, leaving stored call receipts intact. */
export function upgradeFixedTemplate(template, templates) {
  if (template?.provider !== 'deepseek' || !['peak', 'off-peak'].includes(template.band)
      || template.sourceUrl !== deepseekPrices.sourceUrl) return template;
  return templates.find(row => row.provider === 'deepseek' && row.model === template.model) ?? template;
}
