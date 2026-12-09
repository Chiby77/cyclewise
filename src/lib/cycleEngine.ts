/**
 * CycleWise prediction engine.
 *
 * Pure functions only — no React, no storage — so the maths can be unit tested
 * (see `scripts/test-engine.ts`). Every screen reads predictions from here, which
 * keeps Home, Calendar, Statistics, notifications and reports in agreement.
 */
import {
  DateKey,
  addDaysKey,
  diffDays,
  isBetween,
  isValidKey,
  maxKey,
} from './dates';

export type CycleSettings = {
  periodLength: number;
  cycleLength: number;
  lutealPhase: number;
};

export type Phase = 'menstrual' | 'follicular' | 'fertile' | 'ovulation' | 'luteal';
export type PregnancyChance = 'Very low' | 'Low' | 'Medium' | 'High';

export type PeriodRange = { start: DateKey; end: DateKey; length: number };

export type CycleRecord = {
  start: DateKey;
  /** Last day of bleeding for this cycle. */
  periodEnd: DateKey;
  periodLength: number;
  /** Days until the next logged period, or null for the current cycle. */
  length: number | null;
  /** Estimated ovulation day for this cycle. */
  ovulation: DateKey;
  isCurrent: boolean;
};

export type PredictedCycle = {
  start: DateKey;
  periodEnd: DateKey;
  ovulation: DateKey;
  fertileStart: DateKey;
  fertileEnd: DateKey;
};

export type CycleModel = {
  hasData: boolean;
  settings: CycleSettings;
  periods: PeriodRange[];
  cycles: CycleRecord[];
  avgCycleLength: number;
  avgPeriodLength: number;
  /** Shortest/longest of the cycles used for the average (null without 2+ cycles). */
  shortestCycle: number | null;
  longestCycle: number | null;
  /** Standard deviation of the recent cycle lengths in days. */
  variability: number | null;
  regularity: 'regular' | 'somewhat irregular' | 'irregular' | 'unknown';
  /** True when the averages come from the user's own logs instead of settings. */
  learnedFromHistory: boolean;
  currentCycleStart: DateKey | null;
  /** Predicted start of the next period (never moved past today; see `daysLate`). */
  nextPeriodStart: DateKey | null;
  /** Current cycle + the next few predicted cycles. */
  predictions: PredictedCycle[];
  periodDates: Set<DateKey>;
};

export type TodayStatus = {
  hasData: boolean;
  cycleDay: number | null;
  phase: Phase | null;
  periodDay: number | null;
  isOnPeriod: boolean;
  daysUntilPeriod: number | null;
  daysLate: number;
  isLate: boolean;
  isFertile: boolean;
  isOvulationDay: boolean;
  daysUntilOvulation: number | null;
  daysUntilFertile: number | null;
  fertileStart: DateKey | null;
  fertileEnd: DateKey | null;
  ovulation: DateKey | null;
  pregnancyChance: PregnancyChance;
};

export type DayKind = 'period' | 'predictedPeriod' | 'ovulation' | 'fertile' | 'none';

export type DayInfo = {
  kind: DayKind;
  cycleDay: number | null;
  phase: Phase | null;
  pregnancyChance: PregnancyChance;
  isLoggedPeriod: boolean;
};

export const DEFAULT_SETTINGS: CycleSettings = { periodLength: 5, cycleLength: 28, lutealPhase: 14 };

const MIN_VALID_CYCLE = 18;
const MAX_VALID_CYCLE = 60;
/** Two bleeding days separated by more than this many days start a new period. */
const PERIOD_GAP_TOLERANCE = 2;
const CYCLES_FOR_AVERAGE = 6;
const PREDICTION_COUNT = 7;

export function clampSettings(s: Partial<CycleSettings> | null | undefined): CycleSettings {
  const periodLength = clampInt(s?.periodLength, 1, 15, DEFAULT_SETTINGS.periodLength);
  const cycleLength = clampInt(s?.cycleLength, 15, 90, DEFAULT_SETTINGS.cycleLength);
  const lutealPhase = clampInt(s?.lutealPhase, 7, 20, DEFAULT_SETTINGS.lutealPhase);
  return { periodLength, cycleLength, lutealPhase };
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.min(max, Math.max(min, n));
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  return Math.sqrt(mean(values.map((v) => (v - m) ** 2)));
}

/** Group individual bleeding days into periods. */
export function groupPeriods(dates: Iterable<DateKey>): PeriodRange[] {
  const sorted = Array.from(new Set(Array.from(dates).filter(isValidKey))).sort();
  const periods: PeriodRange[] = [];
  for (const d of sorted) {
    const last = periods[periods.length - 1];
    if (last && diffDays(last.end, d) <= PERIOD_GAP_TOLERANCE) {
      last.end = d;
      last.length = diffDays(last.start, d) + 1;
    } else {
      periods.push({ start: d, end: d, length: 1 });
    }
  }
  return periods;
}

function ovulationFor(start: DateKey, cycleLength: number, luteal: number): DateKey {
  // Ovulation can't sensibly happen before the period ends; keep it at least on day 6.
  const offset = Math.max(5, cycleLength - luteal);
  return addDaysKey(start, offset);
}

function predicted(start: DateKey, cycleLength: number, periodLength: number, luteal: number): PredictedCycle {
  const ovulation = ovulationFor(start, cycleLength, luteal);
  return {
    start,
    periodEnd: addDaysKey(start, periodLength - 1),
    ovulation,
    fertileStart: addDaysKey(ovulation, -5),
    fertileEnd: ovulation,
  };
}

export function buildCycleModel(
  periodDates: Iterable<DateKey>,
  rawSettings: Partial<CycleSettings> | null | undefined,
  today: DateKey
): CycleModel {
  const settings = clampSettings(rawSettings);
  // Ignore anything logged in the future — it can't be a real period yet.
  const periods = groupPeriods(Array.from(periodDates).filter((d) => d <= today));
  const periodSet = new Set<DateKey>();
  periods.forEach((p) => {
    for (let i = 0; i < p.length; i++) periodSet.add(addDaysKey(p.start, i));
  });

  const intervals: number[] = [];
  for (let i = 1; i < periods.length; i++) {
    intervals.push(diffDays(periods[i - 1].start, periods[i].start));
  }
  const validIntervals = intervals.filter((n) => n >= MIN_VALID_CYCLE && n <= MAX_VALID_CYCLE);
  const recent = validIntervals.slice(-CYCLES_FOR_AVERAGE);

  // Period length: completed periods only (the latest may still be ongoing).
  const finishedPeriods = periods.filter((p) => diffDays(p.end, today) >= 2);
  const recentPeriodLengths = finishedPeriods
    .map((p) => p.length)
    .filter((n) => n >= 1 && n <= 15)
    .slice(-CYCLES_FOR_AVERAGE);

  const avgCycleLength = recent.length ? Math.round(mean(recent)) : settings.cycleLength;
  const avgPeriodLength = recentPeriodLengths.length
    ? Math.round(mean(recentPeriodLengths))
    : settings.periodLength;
  const variability = recent.length >= 2 ? Math.round(stdDev(recent) * 10) / 10 : null;

  let regularity: CycleModel['regularity'] = 'unknown';
  if (recent.length >= 3 && variability !== null) {
    const spread = Math.max(...recent) - Math.min(...recent);
    regularity = spread <= 7 ? 'regular' : spread <= 14 ? 'somewhat irregular' : 'irregular';
  }

  const cycles: CycleRecord[] = periods.map((p, i) => {
    const next = periods[i + 1];
    const length = next ? diffDays(p.start, next.start) : null;
    const lengthForOvulation = length ?? avgCycleLength;
    return {
      start: p.start,
      periodEnd: p.end,
      periodLength: p.length,
      length,
      ovulation: ovulationFor(p.start, lengthForOvulation, settings.lutealPhase),
      isCurrent: !next,
    };
  });

  const last = periods[periods.length - 1];
  const currentCycleStart = last ? last.start : null;
  let nextPeriodStart: DateKey | null = null;
  const predictions: PredictedCycle[] = [];

  if (currentCycleStart) {
    nextPeriodStart = addDaysKey(currentCycleStart, avgCycleLength);
    // Current cycle (for fertile window/ovulation of the ongoing cycle).
    predictions.push(predicted(currentCycleStart, avgCycleLength, avgPeriodLength, settings.lutealPhase));
    // If the period is late, the next one is expected "any day now" — start predicting from today.
    let cursor = maxKey(nextPeriodStart, today);
    for (let i = 0; i < PREDICTION_COUNT; i++) {
      predictions.push(predicted(cursor, avgCycleLength, avgPeriodLength, settings.lutealPhase));
      cursor = addDaysKey(cursor, avgCycleLength);
    }
  }

  return {
    hasData: periods.length > 0,
    settings,
    periods,
    cycles,
    avgCycleLength,
    avgPeriodLength,
    shortestCycle: recent.length >= 2 ? Math.min(...recent) : null,
    longestCycle: recent.length >= 2 ? Math.max(...recent) : null,
    variability,
    regularity,
    learnedFromHistory: recent.length > 0,
    currentCycleStart,
    nextPeriodStart,
    predictions,
    periodDates: periodSet,
  };
}

function chanceFor(date: DateKey, ovulation: DateKey, fertileStart: DateKey): PregnancyChance {
  const toOv = diffDays(date, ovulation);
  if (toOv === 0 || toOv === 1 || toOv === 2) return 'High';
  if (isBetween(date, fertileStart, ovulation)) return 'Medium';
  if (toOv === -1) return 'Medium';
  if (toOv >= -3 && toOv <= 4) return 'Low';
  return 'Very low';
}

/** The predicted cycle whose [start, next start) span contains `date`. */
function cycleContaining(model: CycleModel, date: DateKey): PredictedCycle | null {
  const preds = model.predictions;
  for (let i = preds.length - 1; i >= 0; i--) {
    if (preds[i].start <= date) return preds[i];
  }
  return null;
}

function phaseFor(cycleDay: number, periodLength: number, date: DateKey, cycle: PredictedCycle): Phase {
  if (cycleDay <= periodLength) return 'menstrual';
  if (date === cycle.ovulation) return 'ovulation';
  if (isBetween(date, cycle.fertileStart, cycle.fertileEnd)) return 'fertile';
  if (date < cycle.fertileStart) return 'follicular';
  return 'luteal';
}

export function getDayInfo(model: CycleModel, date: DateKey, today: DateKey): DayInfo {
  const isLoggedPeriod = model.periodDates.has(date);
  const empty: DayInfo = {
    kind: isLoggedPeriod ? 'period' : 'none',
    cycleDay: null,
    phase: isLoggedPeriod ? 'menstrual' : null,
    pregnancyChance: isLoggedPeriod ? 'Low' : 'Very low',
    isLoggedPeriod,
  };
  if (!model.hasData) return empty;

  // Past days: use the logged cycle they belong to.
  if (date <= today) {
    const cycle = [...model.cycles].reverse().find((c) => c.start <= date);
    if (!cycle) return empty;
    const cycleDay = diffDays(cycle.start, date) + 1;
    const ovulation = cycle.ovulation;
    const fertileStart = addDaysKey(ovulation, -5);
    let kind: DayKind = 'none';
    if (isLoggedPeriod) kind = 'period';
    else if (date === ovulation) kind = 'ovulation';
    else if (isBetween(date, fertileStart, ovulation)) kind = 'fertile';
    const pseudo: PredictedCycle = {
      start: cycle.start,
      periodEnd: cycle.periodEnd,
      ovulation,
      fertileStart,
      fertileEnd: ovulation,
    };
    let phase = phaseFor(cycleDay, cycle.periodLength, date, pseudo);
    if (isLoggedPeriod) phase = 'menstrual';
    else if (phase === 'menstrual') phase = 'follicular';
    return {
      kind,
      cycleDay,
      phase,
      pregnancyChance: isLoggedPeriod ? 'Low' : chanceFor(date, ovulation, fertileStart),
      isLoggedPeriod,
    };
  }

  // Future days: use predictions.
  const cycle = cycleContaining(model, date);
  if (!cycle) return empty;
  const cycleDay = diffDays(cycle.start, date) + 1;
  const isPredictedPeriod = isBetween(date, cycle.start, cycle.periodEnd);
  let kind: DayKind = 'none';
  if (isPredictedPeriod) kind = 'predictedPeriod';
  else if (date === cycle.ovulation) kind = 'ovulation';
  else if (isBetween(date, cycle.fertileStart, cycle.fertileEnd)) kind = 'fertile';
  return {
    kind,
    cycleDay,
    phase: phaseFor(cycleDay, model.avgPeriodLength, date, cycle),
    pregnancyChance: isPredictedPeriod ? 'Very low' : chanceFor(date, cycle.ovulation, cycle.fertileStart),
    isLoggedPeriod,
  };
}

export function getTodayStatus(model: CycleModel, today: DateKey): TodayStatus {
  const blank: TodayStatus = {
    hasData: false,
    cycleDay: null,
    phase: null,
    periodDay: null,
    isOnPeriod: false,
    daysUntilPeriod: null,
    daysLate: 0,
    isLate: false,
    isFertile: false,
    isOvulationDay: false,
    daysUntilOvulation: null,
    daysUntilFertile: null,
    fertileStart: null,
    fertileEnd: null,
    ovulation: null,
    pregnancyChance: 'Very low',
  };
  if (!model.hasData || !model.currentCycleStart || !model.nextPeriodStart) return blank;

  const cycleDay = diffDays(model.currentCycleStart, today) + 1;
  const lastPeriod = model.periods[model.periods.length - 1];
  const isOnPeriod = model.periodDates.has(today);
  // A period that was logged until yesterday is probably still going on.
  const probablyOngoing = !isOnPeriod && lastPeriod.end === addDaysKey(today, -1) && lastPeriod.length < model.avgPeriodLength;
  const current = model.predictions[0];
  const daysUntilPeriod = diffDays(today, model.nextPeriodStart);
  const daysLate = daysUntilPeriod < 0 ? -daysUntilPeriod : 0;

  // Fertile window to show: this cycle's if it hasn't passed, otherwise the next predicted one.
  const upcoming = model.predictions.find((p) => p.fertileEnd >= today) ?? current;
  const isFertile = isBetween(today, upcoming.fertileStart, upcoming.fertileEnd);
  const isOvulationDay = today === upcoming.ovulation;
  const info = getDayInfo(model, today, today);

  return {
    hasData: true,
    cycleDay,
    phase: isOnPeriod || probablyOngoing ? 'menstrual' : info.phase,
    periodDay: isOnPeriod || probablyOngoing ? diffDays(lastPeriod.start, today) + 1 : null,
    isOnPeriod: isOnPeriod || probablyOngoing,
    daysUntilPeriod: daysLate > 0 ? 0 : daysUntilPeriod,
    daysLate,
    isLate: daysLate > 0,
    isFertile,
    isOvulationDay,
    daysUntilOvulation: diffDays(today, upcoming.ovulation),
    daysUntilFertile: isFertile ? 0 : diffDays(today, upcoming.fertileStart),
    fertileStart: upcoming.fertileStart,
    fertileEnd: upcoming.fertileEnd,
    ovulation: upcoming.ovulation,
    pregnancyChance: isOnPeriod ? 'Low' : chanceFor(today, upcoming.ovulation, upcoming.fertileStart),
  };
}

// ---------------------------------------------------------------------------
// Pregnancy
// ---------------------------------------------------------------------------

export type PregnancyStatus = {
  lmp: DateKey;
  dueDate: DateKey;
  gestationalDays: number;
  weeks: number;
  days: number;
  trimester: 1 | 2 | 3;
  daysToGo: number;
  progress: number;
  size: BabySize | null;
};

export type BabySize = { week: number; comparison: string; emoji: string; length: string; weight: string };

/** Typical sizes by gestational week (rounded, from standard growth charts). */
const BABY_SIZES: BabySize[] = [
  { week: 4, comparison: 'poppy seed', emoji: '🌱', length: '0.1 cm', weight: '<1 g' },
  { week: 5, comparison: 'sesame seed', emoji: '🌱', length: '0.2 cm', weight: '<1 g' },
  { week: 6, comparison: 'lentil', emoji: '🫘', length: '0.6 cm', weight: '<1 g' },
  { week: 7, comparison: 'blueberry', emoji: '🫐', length: '1.3 cm', weight: '<1 g' },
  { week: 8, comparison: 'raspberry', emoji: '🍇', length: '1.6 cm', weight: '1 g' },
  { week: 9, comparison: 'cherry', emoji: '🍒', length: '2.3 cm', weight: '2 g' },
  { week: 10, comparison: 'strawberry', emoji: '🍓', length: '3.1 cm', weight: '4 g' },
  { week: 11, comparison: 'fig', emoji: '🍈', length: '4.1 cm', weight: '7 g' },
  { week: 12, comparison: 'lime', emoji: '🍋', length: '5.4 cm', weight: '14 g' },
  { week: 13, comparison: 'pea pod', emoji: '🫛', length: '7.4 cm', weight: '23 g' },
  { week: 14, comparison: 'lemon', emoji: '🍋', length: '8.7 cm', weight: '43 g' },
  { week: 15, comparison: 'apple', emoji: '🍎', length: '10 cm', weight: '70 g' },
  { week: 16, comparison: 'avocado', emoji: '🥑', length: '11.6 cm', weight: '100 g' },
  { week: 17, comparison: 'onion', emoji: '🧅', length: '13 cm', weight: '140 g' },
  { week: 18, comparison: 'sweet potato', emoji: '🍠', length: '14.2 cm', weight: '190 g' },
  { week: 19, comparison: 'mango', emoji: '🥭', length: '15.3 cm', weight: '240 g' },
  { week: 20, comparison: 'banana', emoji: '🍌', length: '25.6 cm', weight: '300 g' },
  { week: 21, comparison: 'carrot', emoji: '🥕', length: '26.7 cm', weight: '360 g' },
  { week: 22, comparison: 'papaya', emoji: '🥭', length: '27.8 cm', weight: '430 g' },
  { week: 23, comparison: 'grapefruit', emoji: '🍊', length: '28.9 cm', weight: '500 g' },
  { week: 24, comparison: 'ear of corn', emoji: '🌽', length: '30 cm', weight: '600 g' },
  { week: 25, comparison: 'cauliflower', emoji: '🥦', length: '34.6 cm', weight: '660 g' },
  { week: 26, comparison: 'lettuce', emoji: '🥬', length: '35.6 cm', weight: '760 g' },
  { week: 27, comparison: 'cabbage', emoji: '🥬', length: '36.6 cm', weight: '875 g' },
  { week: 28, comparison: 'aubergine', emoji: '🍆', length: '37.6 cm', weight: '1 kg' },
  { week: 29, comparison: 'butternut squash', emoji: '🎃', length: '38.6 cm', weight: '1.2 kg' },
  { week: 30, comparison: 'large cabbage', emoji: '🥬', length: '39.9 cm', weight: '1.3 kg' },
  { week: 31, comparison: 'coconut', emoji: '🥥', length: '41.1 cm', weight: '1.5 kg' },
  { week: 32, comparison: 'jicama', emoji: '🥔', length: '42.4 cm', weight: '1.7 kg' },
  { week: 33, comparison: 'pineapple', emoji: '🍍', length: '43.7 cm', weight: '1.9 kg' },
  { week: 34, comparison: 'cantaloupe', emoji: '🍈', length: '45 cm', weight: '2.1 kg' },
  { week: 35, comparison: 'honeydew melon', emoji: '🍈', length: '46.2 cm', weight: '2.4 kg' },
  { week: 36, comparison: 'romaine lettuce', emoji: '🥬', length: '47.4 cm', weight: '2.6 kg' },
  { week: 37, comparison: 'swiss chard', emoji: '🥬', length: '48.6 cm', weight: '2.9 kg' },
  { week: 38, comparison: 'leek', emoji: '🥬', length: '49.8 cm', weight: '3.1 kg' },
  { week: 39, comparison: 'mini watermelon', emoji: '🍉', length: '50.7 cm', weight: '3.3 kg' },
  { week: 40, comparison: 'small pumpkin', emoji: '🎃', length: '51.2 cm', weight: '3.5 kg' },
];

export function getPregnancyStatus(lmp: DateKey, today: DateKey): PregnancyStatus {
  const gestationalDays = Math.max(0, diffDays(lmp, today));
  const weeks = Math.floor(gestationalDays / 7);
  const days = gestationalDays % 7;
  const dueDate = addDaysKey(lmp, 280);
  const trimester: 1 | 2 | 3 = weeks < 14 ? 1 : weeks < 28 ? 2 : 3;
  const size = weeks < 4 ? null : BABY_SIZES.find((s) => s.week === Math.min(40, weeks)) ?? null;
  return {
    lmp,
    dueDate,
    gestationalDays,
    weeks,
    days,
    trimester,
    daysToGo: Math.max(0, diffDays(today, dueDate)),
    progress: Math.min(1, gestationalDays / 280),
    size,
  };
}

/** Convert a known due date to the equivalent last-menstrual-period date. */
export function lmpFromDueDate(dueDate: DateKey): DateKey {
  return addDaysKey(dueDate, -280);
}

// ---------------------------------------------------------------------------
// Copy helpers shared by several screens
// ---------------------------------------------------------------------------

export const PHASE_INFO: Record<Phase, { label: string; short: string; description: string; tips: string[] }> = {
  menstrual: {
    label: 'Menstrual phase',
    short: 'Period',
    description:
      'Hormone levels are at their lowest and the uterine lining sheds. Energy is often lower — rest is productive right now.',
    tips: [
      'Iron-rich foods (beans, leafy greens, lean meat) help replace what you lose.',
      'Heat on the lower belly and gentle stretching can ease cramps.',
      'Keep water close — hydration can reduce bloating and headaches.',
    ],
  },
  follicular: {
    label: 'Follicular phase',
    short: 'Follicular',
    description:
      'Oestrogen is rising as your body prepares an egg. Many people feel more energetic, social and focused.',
    tips: [
      'A good time for harder workouts and trying new things.',
      'Protein and complex carbs support rising energy.',
      'Plan demanding tasks for this stretch if you can.',
    ],
  },
  fertile: {
    label: 'Fertile window',
    short: 'Fertile',
    description:
      'Sperm can survive up to five days, so the days before ovulation carry the highest chance of pregnancy.',
    tips: [
      'Trying to conceive? Sex every 1–2 days in this window gives the best odds.',
      'Avoiding pregnancy? Use reliable contraception — apps are not birth control.',
      'Clear, stretchy discharge is a common sign ovulation is near.',
    ],
  },
  ovulation: {
    label: 'Ovulation',
    short: 'Ovulation',
    description:
      'An egg is released and lives for about 12–24 hours. Some notice a twinge of one-sided pain or a slight temperature rise afterwards.',
    tips: [
      'Highest chance of pregnancy today and the two days before.',
      'Track basal temperature for a few cycles to confirm your pattern.',
      'Libido and confidence often peak around now.',
    ],
  },
  luteal: {
    label: 'Luteal phase',
    short: 'Luteal',
    description:
      'Progesterone rises. Towards the end of this phase PMS symptoms like bloating, tender breasts and mood changes are common.',
    tips: [
      'Magnesium-rich foods (nuts, seeds, dark chocolate) may help with PMS.',
      'Lower-intensity movement like walking or yoga can feel better now.',
      'Cut back on salt and caffeine if you bloat or feel on edge.',
    ],
  },
};
