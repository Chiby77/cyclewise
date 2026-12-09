import type { DailyLog, UserProfile } from '@/db/sqlite';
import type { CycleModel } from './cycleEngine';
import { DateKey, addDaysKey, formatMedium } from './dates';
import { formatMetric, formatSleep } from './units';

export type ReportOptions = {
  months: number;
  includeSexualActivity: boolean;
  includeNotes: boolean;
};

function topCounts(lists: string[][], limit: number, exclude: Set<string> = new Set()) {
  const m = new Map<string, number>();
  lists.forEach((l) => l.forEach((x) => !exclude.has(x) && m.set(x, (m.get(x) ?? 0) + 1)));
  return Array.from(m.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}

function avg(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

/** Plain-text summary a person can share with a clinician (email, WhatsApp, print). */
export function buildDoctorReport(args: {
  name: string | null;
  profile: UserProfile;
  model: CycleModel;
  logs: DailyLog[];
  today: DateKey;
  options: ReportOptions;
}): string {
  const { name, profile, model, logs, today, options } = args;
  const since = addDaysKey(today, -Math.round(options.months * 30.4));
  const inRange = logs.filter((l) => l.log_date >= since && l.log_date <= today);
  const system = profile.measurement_system;
  const lines: string[] = [];
  const hr = '────────────────────────';

  lines.push('CYCLEWISE HEALTH SUMMARY');
  lines.push(hr);
  if (name) lines.push(`Name: ${name}`);
  lines.push(`Period covered: ${formatMedium(since)} – ${formatMedium(today)}`);
  lines.push(`Generated: ${formatMedium(today)}`);
  lines.push('');

  lines.push('CYCLE OVERVIEW');
  lines.push(hr);
  if (!model.hasData) {
    lines.push('No periods logged.');
  } else {
    lines.push(`Average cycle length: ${model.avgCycleLength} days${model.learnedFromHistory ? '' : ' (user setting, not enough history)'}`);
    lines.push(`Average period length: ${model.avgPeriodLength} days`);
    if (model.shortestCycle !== null) lines.push(`Shortest / longest cycle: ${model.shortestCycle} / ${model.longestCycle} days`);
    if (model.variability !== null) lines.push(`Cycle-length variation (SD): ${model.variability} days — ${model.regularity}`);
    if (model.currentCycleStart) lines.push(`Last period started: ${formatMedium(model.currentCycleStart)}`);
    if (model.nextPeriodStart) {
      const late = model.nextPeriodStart < today;
      lines.push(late ? `Next period was expected ${formatMedium(model.nextPeriodStart)} (late)` : `Next period expected: ${formatMedium(model.nextPeriodStart)}`);
    }
  }
  lines.push('');

  const cycles = model.cycles.filter((c) => c.start >= since);
  if (cycles.length) {
    lines.push('CYCLES');
    lines.push(hr);
    cycles.forEach((c) => {
      const len = c.length !== null ? `${c.length}-day cycle` : 'current cycle';
      lines.push(`• ${formatMedium(c.start)}: ${c.periodLength}-day period, ${len}`);
    });
    lines.push('');
  }

  const flowCounts = topCounts(inRange.filter((l) => l.flow).map((l) => [l.flow as string]), 5);
  if (flowCounts.length) {
    lines.push('BLEEDING');
    lines.push(hr);
    flowCounts.forEach(([f, n]) => lines.push(`• ${f}: ${n} day${n === 1 ? '' : 's'}`));
    lines.push('');
  }

  const symptoms = topCounts(inRange.map((l) => [...l.symptoms, ...l.digestion]), 10, new Set(['Everything is fine']));
  lines.push('MOST FREQUENT SYMPTOMS');
  lines.push(hr);
  if (symptoms.length) symptoms.forEach(([s, n]) => lines.push(`• ${s}: ${n} day${n === 1 ? '' : 's'}`));
  else lines.push('None logged.');
  lines.push('');

  const moods = topCounts(inRange.map((l) => l.moods), 6);
  if (moods.length) {
    lines.push('MOOD');
    lines.push(hr);
    moods.forEach(([s, n]) => lines.push(`• ${s}: ${n} day${n === 1 ? '' : 's'}`));
    lines.push('');
  }

  const discharge = topCounts(inRange.filter((l) => l.discharge).map((l) => [l.discharge as string]), 5);
  if (discharge.length) {
    lines.push('DISCHARGE');
    lines.push(hr);
    discharge.forEach(([s, n]) => lines.push(`• ${s}: ${n} day${n === 1 ? '' : 's'}`));
    lines.push('');
  }

  const tests = inRange.filter((l) => l.tests?.pregnancy || l.tests?.ovulation);
  if (tests.length) {
    lines.push('TESTS');
    lines.push(hr);
    tests.forEach((l) => {
      const parts = [l.tests?.pregnancy ? `pregnancy ${l.tests.pregnancy.toLowerCase()}` : null, l.tests?.ovulation ? l.tests.ovulation.toLowerCase() : null].filter(Boolean);
      lines.push(`• ${formatMedium(l.log_date)}: ${parts.join(', ')}`);
    });
    lines.push('');
  }

  const temps = inRange.filter((l) => l.temperature != null).map((l) => l.temperature as number);
  const weights = inRange.filter((l) => l.weight != null);
  const sleep = avg(inRange.filter((l) => l.sleep_minutes != null).map((l) => l.sleep_minutes as number));
  if (temps.length || weights.length || sleep !== null) {
    lines.push('MEASUREMENTS');
    lines.push(hr);
    if (temps.length)
      lines.push(`• Temperature: ${formatMetric(system, 'temperature', Math.min(...temps))} – ${formatMetric(system, 'temperature', Math.max(...temps))} (${temps.length} readings)`);
    if (weights.length) {
      const first = weights[0];
      const last = weights[weights.length - 1];
      lines.push(`• Weight: ${formatMetric(system, 'weight', first.weight)} (${formatMedium(first.log_date)}) → ${formatMetric(system, 'weight', last.weight)} (${formatMedium(last.log_date)})`);
    }
    if (sleep !== null) lines.push(`• Average sleep: ${formatSleep(sleep)}`);
    lines.push('');
  }

  if (options.includeSexualActivity) {
    const sex = topCounts(inRange.map((l) => l.sex_activity), 6);
    if (sex.length) {
      lines.push('SEXUAL ACTIVITY');
      lines.push(hr);
      sex.forEach(([s, n]) => lines.push(`• ${s}: ${n} day${n === 1 ? '' : 's'}`));
      lines.push('');
    }
  }

  if (options.includeNotes) {
    const notes = inRange.filter((l) => l.note?.trim()).slice(-15);
    if (notes.length) {
      lines.push('NOTES');
      lines.push(hr);
      notes.forEach((l) => lines.push(`• ${formatMedium(l.log_date)}: ${l.note!.trim()}`));
      lines.push('');
    }
  }

  lines.push(hr);
  lines.push('Self-reported data from the CycleWise app. Predictions are estimates, not a diagnosis.');
  return lines.join('\n');
}
