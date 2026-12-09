/**
 * Unit tests for the cycle engine and date helpers.
 * Run with:  npm run test:engine
 */
import assert from 'node:assert/strict';
import { addDaysKey, diffDays, monthGrid, rangeKeys } from '../src/lib/dates';
import {
  buildCycleModel,
  getDayInfo,
  getPregnancyStatus,
  getTodayStatus,
  groupPeriods,
  clampSettings,
} from '../src/lib/cycleEngine';

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}`);
    throw e;
  }
}

const settings = { periodLength: 5, cycleLength: 28, lutealPhase: 14 };

function period(start: string, len: number): string[] {
  return rangeKeys(start, addDaysKey(start, len - 1));
}

console.log('dates');
test('diffDays across DST and months', () => {
  assert.equal(diffDays('2026-03-28', '2026-04-02'), 5);
  assert.equal(diffDays('2026-10-24', '2026-10-27'), 3);
  assert.equal(diffDays('2026-12-31', '2027-01-01'), 1);
});
test('monthGrid starts on Monday and has full weeks', () => {
  const grid = monthGrid(2026, 1); // Feb 2026 starts on a Sunday
  assert.equal(grid[0][6], '2026-02-01');
  grid.forEach((w) => assert.equal(w.length, 7));
});

console.log('engine');
test('empty history has no data and falls back to settings', () => {
  const m = buildCycleModel([], settings, '2026-12-09');
  assert.equal(m.hasData, false);
  assert.equal(m.avgCycleLength, 28);
  const s = getTodayStatus(m, '2026-12-09');
  assert.equal(s.hasData, false);
  assert.equal(s.cycleDay, null);
});

test('groups bleeding days with a one-day gap into one period', () => {
  const p = groupPeriods(['2026-01-01', '2026-01-02', '2026-01-04', '2026-01-20']);
  assert.equal(p.length, 2);
  assert.equal(p[0].length, 4);
});

test('learns cycle length from history', () => {
  const dates = [...period('2026-08-01', 5), ...period('2026-08-31', 5), ...period('2026-09-30', 4)];
  const m = buildCycleModel(dates, settings, '2026-10-10');
  assert.equal(m.avgCycleLength, 30);
  assert.equal(m.learnedFromHistory, true);
  assert.equal(m.nextPeriodStart, '2026-10-30');
  assert.equal(m.avgPeriodLength, 5); // two finished 5-day periods + one 4-day -> 4.67 -> 5
});

test('today status: cycle day, period day and countdown', () => {
  const dates = period('2026-12-07', 3);
  const m = buildCycleModel(dates, settings, '2026-12-09');
  const s = getTodayStatus(m, '2026-12-09');
  assert.equal(s.cycleDay, 3);
  assert.equal(s.isOnPeriod, true);
  assert.equal(s.periodDay, 3);
  assert.equal(s.daysUntilPeriod, 26);
  assert.equal(s.phase, 'menstrual');
});

test('ongoing period logged until yesterday still counts', () => {
  const m = buildCycleModel(period('2026-12-07', 2), settings, '2026-12-09');
  const s = getTodayStatus(m, '2026-12-09');
  assert.equal(s.isOnPeriod, true);
  assert.equal(s.periodDay, 3);
});

test('late period is reported instead of silently rolling forward', () => {
  const m = buildCycleModel(period('2026-10-01', 5), settings, '2026-11-03');
  const s = getTodayStatus(m, '2026-11-03');
  assert.equal(s.isLate, true);
  assert.equal(s.daysLate, 5);
  assert.equal(s.daysUntilPeriod, 0);
  // The next prediction starts today rather than in the past.
  assert.equal(m.predictions[1].start, '2026-11-03');
});

test('ovulation and fertile window', () => {
  const m = buildCycleModel(period('2026-12-01', 5), settings, '2026-12-05');
  const s = getTodayStatus(m, '2026-12-05');
  assert.equal(s.ovulation, '2026-12-15');
  assert.equal(s.fertileStart, '2026-12-10');
  assert.equal(s.daysUntilFertile, 5);
  const ov = getDayInfo(m, '2026-12-15', '2026-12-05');
  assert.equal(ov.kind, 'ovulation');
  assert.equal(ov.pregnancyChance, 'High');
  const fertile = getDayInfo(m, '2026-12-11', '2026-12-05');
  assert.equal(fertile.kind, 'fertile');
  const predictedPeriod = getDayInfo(m, '2026-12-30', '2026-12-05');
  assert.equal(predictedPeriod.kind, 'predictedPeriod');
  const normal = getDayInfo(m, '2026-12-20', '2026-12-05');
  assert.equal(normal.phase, 'luteal');
});

test('fertile window moves to next cycle once passed', () => {
  const m = buildCycleModel(period('2026-12-01', 5), settings, '2026-12-20');
  const s = getTodayStatus(m, '2026-12-20');
  assert.equal(s.isFertile, false);
  assert.equal(s.ovulation, '2027-01-12');
});

test('future logs are ignored', () => {
  const m = buildCycleModel(['2027-05-01'], settings, '2026-12-09');
  assert.equal(m.hasData, false);
});

test('outlier cycles are excluded from the average', () => {
  const dates = [...period('2026-01-01', 5), ...period('2026-01-29', 5), ...period('2026-05-29', 5), ...period('2026-06-26', 5)];
  const m = buildCycleModel(dates, settings, '2026-07-01');
  assert.equal(m.avgCycleLength, 28);
});

test('regularity classification', () => {
  const starts = ['2026-01-01', '2026-01-29', '2026-02-26', '2026-03-26', '2026-04-23'];
  const m = buildCycleModel(starts.flatMap((s) => period(s, 5)), settings, '2026-05-01');
  assert.equal(m.regularity, 'regular');
  assert.equal(m.variability, 0);
});

test('settings are clamped', () => {
  const s = clampSettings({ periodLength: 0, cycleLength: 500, lutealPhase: NaN });
  assert.deepEqual(s, { periodLength: 1, cycleLength: 90, lutealPhase: 14 });
});

test('pregnancy status', () => {
  const p = getPregnancyStatus('2026-09-01', '2026-12-09');
  assert.equal(p.weeks, 14);
  assert.equal(p.days, 1);
  assert.equal(p.trimester, 2);
  assert.equal(p.dueDate, '2027-06-08');
  assert.equal(p.size?.comparison, 'lemon');
});

console.log(`\n${passed} tests passed`);
