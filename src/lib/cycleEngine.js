"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PHASE_INFO = exports.DEFAULT_SETTINGS = void 0;
exports.clampSettings = clampSettings;
exports.groupPeriods = groupPeriods;
exports.buildCycleModel = buildCycleModel;
exports.getDayInfo = getDayInfo;
exports.getTodayStatus = getTodayStatus;
exports.getPregnancyStatus = getPregnancyStatus;
exports.lmpFromDueDate = lmpFromDueDate;
/**
 * CycleWise prediction engine.
 *
 * Pure functions only — no React, no storage — so the maths can be unit tested
 * (see `scripts/test-engine.ts`). Every screen reads predictions from here, which
 * keeps Home, Calendar, Statistics, notifications and reports in agreement.
 */
const dates_1 = require("./dates");
exports.DEFAULT_SETTINGS = { periodLength: 5, cycleLength: 28, lutealPhase: 14 };
const MIN_VALID_CYCLE = 18;
const MAX_VALID_CYCLE = 60;
/** Two bleeding days separated by more than this many days start a new period. */
const PERIOD_GAP_TOLERANCE = 2;
const CYCLES_FOR_AVERAGE = 6;
const PREDICTION_COUNT = 7;
function clampSettings(s) {
    const periodLength = clampInt(s?.periodLength, 1, 15, exports.DEFAULT_SETTINGS.periodLength);
    const cycleLength = clampInt(s?.cycleLength, 15, 90, exports.DEFAULT_SETTINGS.cycleLength);
    const lutealPhase = clampInt(s?.lutealPhase, 7, 20, exports.DEFAULT_SETTINGS.lutealPhase);
    return { periodLength, cycleLength, lutealPhase };
}
function clampInt(v, min, max, fallback) {
    const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
    return Math.min(max, Math.max(min, n));
}
function mean(values) {
    return values.reduce((a, b) => a + b, 0) / values.length;
}
function stdDev(values) {
    if (values.length < 2)
        return 0;
    const m = mean(values);
    return Math.sqrt(mean(values.map((v) => (v - m) ** 2)));
}
/** Group individual bleeding days into periods. */
function groupPeriods(dates) {
    const sorted = Array.from(new Set(Array.from(dates).filter(dates_1.isValidKey))).sort();
    const periods = [];
    for (const d of sorted) {
        const last = periods[periods.length - 1];
        if (last && (0, dates_1.diffDays)(last.end, d) <= PERIOD_GAP_TOLERANCE) {
            last.end = d;
            last.length = (0, dates_1.diffDays)(last.start, d) + 1;
        }
        else {
            periods.push({ start: d, end: d, length: 1 });
        }
    }
    return periods;
}
function ovulationFor(start, cycleLength, luteal) {
    // Ovulation can't sensibly happen before the period ends; keep it at least on day 6.
    const offset = Math.max(5, cycleLength - luteal);
    return (0, dates_1.addDaysKey)(start, offset);
}
function predicted(start, cycleLength, periodLength, luteal) {
    const ovulation = ovulationFor(start, cycleLength, luteal);
    return {
        start,
        periodEnd: (0, dates_1.addDaysKey)(start, periodLength - 1),
        ovulation,
        fertileStart: (0, dates_1.addDaysKey)(ovulation, -5),
        fertileEnd: ovulation,
    };
}
function buildCycleModel(periodDates, rawSettings, today) {
    const settings = clampSettings(rawSettings);
    // Ignore anything logged in the future — it can't be a real period yet.
    const periods = groupPeriods(Array.from(periodDates).filter((d) => d <= today));
    const periodSet = new Set();
    periods.forEach((p) => {
        for (let i = 0; i < p.length; i++)
            periodSet.add((0, dates_1.addDaysKey)(p.start, i));
    });
    const intervals = [];
    for (let i = 1; i < periods.length; i++) {
        intervals.push((0, dates_1.diffDays)(periods[i - 1].start, periods[i].start));
    }
    const validIntervals = intervals.filter((n) => n >= MIN_VALID_CYCLE && n <= MAX_VALID_CYCLE);
    const recent = validIntervals.slice(-CYCLES_FOR_AVERAGE);
    // Period length: completed periods only (the latest may still be ongoing).
    const finishedPeriods = periods.filter((p) => (0, dates_1.diffDays)(p.end, today) >= 2);
    const recentPeriodLengths = finishedPeriods
        .map((p) => p.length)
        .filter((n) => n >= 1 && n <= 15)
        .slice(-CYCLES_FOR_AVERAGE);
    const avgCycleLength = recent.length ? Math.round(mean(recent)) : settings.cycleLength;
    const avgPeriodLength = recentPeriodLengths.length
        ? Math.round(mean(recentPeriodLengths))
        : settings.periodLength;
    const variability = recent.length >= 2 ? Math.round(stdDev(recent) * 10) / 10 : null;
    let regularity = 'unknown';
    if (recent.length >= 3 && variability !== null) {
        const spread = Math.max(...recent) - Math.min(...recent);
        regularity = spread <= 7 ? 'regular' : spread <= 14 ? 'somewhat irregular' : 'irregular';
    }
    const cycles = periods.map((p, i) => {
        const next = periods[i + 1];
        const length = next ? (0, dates_1.diffDays)(p.start, next.start) : null;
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
    let nextPeriodStart = null;
    const predictions = [];
    if (currentCycleStart) {
        nextPeriodStart = (0, dates_1.addDaysKey)(currentCycleStart, avgCycleLength);
        // Current cycle (for fertile window/ovulation of the ongoing cycle).
        predictions.push(predicted(currentCycleStart, avgCycleLength, avgPeriodLength, settings.lutealPhase));
        // If the period is late, the next one is expected "any day now" — start predicting from today.
        let cursor = (0, dates_1.maxKey)(nextPeriodStart, today);
        for (let i = 0; i < PREDICTION_COUNT; i++) {
            predictions.push(predicted(cursor, avgCycleLength, avgPeriodLength, settings.lutealPhase));
            cursor = (0, dates_1.addDaysKey)(cursor, avgCycleLength);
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
function chanceFor(date, ovulation, fertileStart) {
    const toOv = (0, dates_1.diffDays)(date, ovulation);
    if (toOv === 0 || toOv === 1 || toOv === 2)
        return 'High';
    if ((0, dates_1.isBetween)(date, fertileStart, ovulation))
        return 'Medium';
    if (toOv === -1)
        return 'Medium';
    if (toOv >= -3 && toOv <= 4)
        return 'Low';
    return 'Very low';
}
/** The predicted cycle whose [start, next start) span contains `date`. */
function cycleContaining(model, date) {
    const preds = model.predictions;
    for (let i = preds.length - 1; i >= 0; i--) {
        if (preds[i].start <= date)
            return preds[i];
    }
    return null;
}
function phaseFor(cycleDay, periodLength, date, cycle) {
    if (cycleDay <= periodLength)
        return 'menstrual';
    if (date === cycle.ovulation)
        return 'ovulation';
    if ((0, dates_1.isBetween)(date, cycle.fertileStart, cycle.fertileEnd))
        return 'fertile';
    if (date < cycle.fertileStart)
        return 'follicular';
    return 'luteal';
}
function getDayInfo(model, date, today) {
    const isLoggedPeriod = model.periodDates.has(date);
    const empty = {
        kind: isLoggedPeriod ? 'period' : 'none',
        cycleDay: null,
        phase: isLoggedPeriod ? 'menstrual' : null,
        pregnancyChance: isLoggedPeriod ? 'Low' : 'Very low',
        isLoggedPeriod,
    };
    if (!model.hasData)
        return empty;
    // Past days: use the logged cycle they belong to.
    if (date <= today) {
        const cycle = [...model.cycles].reverse().find((c) => c.start <= date);
        if (!cycle)
            return empty;
        const cycleDay = (0, dates_1.diffDays)(cycle.start, date) + 1;
        const ovulation = cycle.ovulation;
        const fertileStart = (0, dates_1.addDaysKey)(ovulation, -5);
        let kind = 'none';
        if (isLoggedPeriod)
            kind = 'period';
        else if (date === ovulation)
            kind = 'ovulation';
        else if ((0, dates_1.isBetween)(date, fertileStart, ovulation))
            kind = 'fertile';
        const pseudo = {
            start: cycle.start,
            periodEnd: cycle.periodEnd,
            ovulation,
            fertileStart,
            fertileEnd: ovulation,
        };
        let phase = phaseFor(cycleDay, cycle.periodLength, date, pseudo);
        if (isLoggedPeriod)
            phase = 'menstrual';
        else if (phase === 'menstrual')
            phase = 'follicular';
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
    if (!cycle)
        return empty;
    const cycleDay = (0, dates_1.diffDays)(cycle.start, date) + 1;
    const isPredictedPeriod = (0, dates_1.isBetween)(date, cycle.start, cycle.periodEnd);
    let kind = 'none';
    if (isPredictedPeriod)
        kind = 'predictedPeriod';
    else if (date === cycle.ovulation)
        kind = 'ovulation';
    else if ((0, dates_1.isBetween)(date, cycle.fertileStart, cycle.fertileEnd))
        kind = 'fertile';
    return {
        kind,
        cycleDay,
        phase: phaseFor(cycleDay, model.avgPeriodLength, date, cycle),
        pregnancyChance: isPredictedPeriod ? 'Very low' : chanceFor(date, cycle.ovulation, cycle.fertileStart),
        isLoggedPeriod,
    };
}
function getTodayStatus(model, today) {
    const blank = {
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
    if (!model.hasData || !model.currentCycleStart || !model.nextPeriodStart)
        return blank;
    const cycleDay = (0, dates_1.diffDays)(model.currentCycleStart, today) + 1;
    const lastPeriod = model.periods[model.periods.length - 1];
    const isOnPeriod = model.periodDates.has(today);
    // A period that was logged until yesterday is probably still going on.
    const probablyOngoing = !isOnPeriod && lastPeriod.end === (0, dates_1.addDaysKey)(today, -1) && lastPeriod.length < model.avgPeriodLength;
    const current = model.predictions[0];
    const daysUntilPeriod = (0, dates_1.diffDays)(today, model.nextPeriodStart);
    const daysLate = daysUntilPeriod < 0 ? -daysUntilPeriod : 0;
    // Fertile window to show: this cycle's if it hasn't passed, otherwise the next predicted one.
    const upcoming = model.predictions.find((p) => p.fertileEnd >= today) ?? current;
    const isFertile = (0, dates_1.isBetween)(today, upcoming.fertileStart, upcoming.fertileEnd);
    const isOvulationDay = today === upcoming.ovulation;
    const info = getDayInfo(model, today, today);
    return {
        hasData: true,
        cycleDay,
        phase: isOnPeriod || probablyOngoing ? 'menstrual' : info.phase,
        periodDay: isOnPeriod || probablyOngoing ? (0, dates_1.diffDays)(lastPeriod.start, today) + 1 : null,
        isOnPeriod: isOnPeriod || probablyOngoing,
        daysUntilPeriod: daysLate > 0 ? 0 : daysUntilPeriod,
        daysLate,
        isLate: daysLate > 0,
        isFertile,
        isOvulationDay,
        daysUntilOvulation: (0, dates_1.diffDays)(today, upcoming.ovulation),
        daysUntilFertile: isFertile ? 0 : (0, dates_1.diffDays)(today, upcoming.fertileStart),
        fertileStart: upcoming.fertileStart,
        fertileEnd: upcoming.fertileEnd,
        ovulation: upcoming.ovulation,
        pregnancyChance: isOnPeriod ? 'Low' : chanceFor(today, upcoming.ovulation, upcoming.fertileStart),
    };
}
/** Typical sizes by gestational week (rounded, from standard growth charts). */
const BABY_SIZES = [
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
function getPregnancyStatus(lmp, today) {
    const gestationalDays = Math.max(0, (0, dates_1.diffDays)(lmp, today));
    const weeks = Math.floor(gestationalDays / 7);
    const days = gestationalDays % 7;
    const dueDate = (0, dates_1.addDaysKey)(lmp, 280);
    const trimester = weeks < 14 ? 1 : weeks < 28 ? 2 : 3;
    const size = weeks < 4 ? null : BABY_SIZES.find((s) => s.week === Math.min(40, weeks)) ?? null;
    return {
        lmp,
        dueDate,
        gestationalDays,
        weeks,
        days,
        trimester,
        daysToGo: Math.max(0, (0, dates_1.diffDays)(today, dueDate)),
        progress: Math.min(1, gestationalDays / 280),
        size,
    };
}
/** Convert a known due date to the equivalent last-menstrual-period date. */
function lmpFromDueDate(dueDate) {
    return (0, dates_1.addDaysKey)(dueDate, -280);
}
// ---------------------------------------------------------------------------
// Copy helpers shared by several screens
// ---------------------------------------------------------------------------
exports.PHASE_INFO = {
    menstrual: {
        label: 'Menstrual phase',
        short: 'Period',
        description: 'Hormone levels are at their lowest and the uterine lining sheds. Energy is often lower — rest is productive right now.',
        tips: [
            'Iron-rich foods (beans, leafy greens, lean meat) help replace what you lose.',
            'Heat on the lower belly and gentle stretching can ease cramps.',
            'Keep water close — hydration can reduce bloating and headaches.',
        ],
    },
    follicular: {
        label: 'Follicular phase',
        short: 'Follicular',
        description: 'Oestrogen is rising as your body prepares an egg. Many people feel more energetic, social and focused.',
        tips: [
            'A good time for harder workouts and trying new things.',
            'Protein and complex carbs support rising energy.',
            'Plan demanding tasks for this stretch if you can.',
        ],
    },
    fertile: {
        label: 'Fertile window',
        short: 'Fertile',
        description: 'Sperm can survive up to five days, so the days before ovulation carry the highest chance of pregnancy.',
        tips: [
            'Trying to conceive? Sex every 1–2 days in this window gives the best odds.',
            'Avoiding pregnancy? Use reliable contraception — apps are not birth control.',
            'Clear, stretchy discharge is a common sign ovulation is near.',
        ],
    },
    ovulation: {
        label: 'Ovulation',
        short: 'Ovulation',
        description: 'An egg is released and lives for about 12–24 hours. Some notice a twinge of one-sided pain or a slight temperature rise afterwards.',
        tips: [
            'Highest chance of pregnancy today and the two days before.',
            'Track basal temperature for a few cycles to confirm your pattern.',
            'Libido and confidence often peak around now.',
        ],
    },
    luteal: {
        label: 'Luteal phase',
        short: 'Luteal',
        description: 'Progesterone rises. Towards the end of this phase PMS symptoms like bloating, tender breasts and mood changes are common.',
        tips: [
            'Magnesium-rich foods (nuts, seeds, dark chocolate) may help with PMS.',
            'Lower-intensity movement like walking or yoga can feel better now.',
            'Cut back on salt and caffeine if you bloat or feel on edge.',
        ],
    },
};
