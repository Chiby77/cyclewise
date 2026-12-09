"use strict";
/**
 * Small, dependency-free date helpers that work on local calendar days.
 *
 * All health data is keyed by a local "date key" in the form `yyyy-MM-dd`.
 * Working with keys (instead of Date objects) avoids the classic timezone bug
 * where `new Date('2026-03-01')` is parsed as UTC midnight and lands on the
 * previous day for users west of Greenwich.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.toKey = toKey;
exports.fromKey = fromKey;
exports.isValidKey = isValidKey;
exports.todayKey = todayKey;
exports.makeKey = makeKey;
exports.addDaysKey = addDaysKey;
exports.diffDays = diffDays;
exports.compareKeys = compareKeys;
exports.isBetween = isBetween;
exports.minKey = minKey;
exports.maxKey = maxKey;
exports.rangeKeys = rangeKeys;
exports.startOfWeekKey = startOfWeekKey;
exports.monthGrid = monthGrid;
exports.weekdayLabels = weekdayLabels;
exports.dayOfMonth = dayOfMonth;
exports.weekdayShort = weekdayShort;
exports.monthLabel = monthLabel;
exports.formatShort = formatShort;
exports.formatMedium = formatMedium;
exports.formatLong = formatLong;
exports.formatRelative = formatRelative;
exports.pluralDays = pluralDays;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function pad(n) {
    return n < 10 ? `0${n}` : String(n);
}
function toKey(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function fromKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
}
function isValidKey(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key))
        return false;
    const d = fromKey(key);
    return toKey(d) === key;
}
function todayKey(now = new Date()) {
    return toKey(now);
}
function makeKey(year, monthIndex, day) {
    return toKey(new Date(year, monthIndex, day));
}
function addDaysKey(key, days) {
    const d = fromKey(key);
    d.setDate(d.getDate() + days);
    return toKey(d);
}
/** Whole calendar days from `a` to `b` (positive when b is after a). */
function diffDays(a, b) {
    const da = fromKey(a);
    const db = fromKey(b);
    // Use UTC to neutralise daylight-saving shifts.
    const ua = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
    const ub = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate());
    return Math.round((ub - ua) / MS_PER_DAY);
}
function compareKeys(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
}
function isBetween(key, start, end) {
    return key >= start && key <= end;
}
function minKey(a, b) {
    return a <= b ? a : b;
}
function maxKey(a, b) {
    return a >= b ? a : b;
}
function rangeKeys(start, end) {
    const out = [];
    let cur = start;
    let guard = 0;
    while (cur <= end && guard < 3660) {
        out.push(cur);
        cur = addDaysKey(cur, 1);
        guard += 1;
    }
    return out;
}
function startOfWeekKey(key, weekStartsOn = 1) {
    const d = fromKey(key);
    const dow = d.getDay();
    const delta = (dow - weekStartsOn + 7) % 7;
    return addDaysKey(key, -delta);
}
function monthGrid(year, monthIndex, weekStartsOn = 1) {
    const first = new Date(year, monthIndex, 1);
    const offset = (first.getDay() - weekStartsOn + 7) % 7;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < offset; i++)
        cells.push(null);
    for (let day = 1; day <= daysInMonth; day++)
        cells.push(makeKey(year, monthIndex, day));
    while (cells.length % 7 !== 0)
        cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7)
        weeks.push(cells.slice(i, i + 7));
    return weeks;
}
function weekdayLabels(weekStartsOn = 1) {
    return [...WEEKDAYS_SHORT.slice(weekStartsOn), ...WEEKDAYS_SHORT.slice(0, weekStartsOn)];
}
function dayOfMonth(key) {
    return Number(key.slice(8, 10));
}
function weekdayShort(key) {
    return WEEKDAYS_SHORT[fromKey(key).getDay()];
}
function monthLabel(year, monthIndex) {
    return `${MONTHS_LONG[monthIndex]} ${year}`;
}
/** "12 Mar" */
function formatShort(key) {
    const d = fromKey(key);
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}
/** "12 Mar 2026" */
function formatMedium(key) {
    const d = fromKey(key);
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}
/** "Thursday, 12 March" */
function formatLong(key) {
    const d = fromKey(key);
    const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()];
    return `${weekday}, ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;
}
/** "Today", "Yesterday", "Tomorrow" or "12 Mar". */
function formatRelative(key, today = todayKey()) {
    const delta = diffDays(today, key);
    if (delta === 0)
        return 'Today';
    if (delta === -1)
        return 'Yesterday';
    if (delta === 1)
        return 'Tomorrow';
    return formatShort(key);
}
function pluralDays(n) {
    return `${n} day${n === 1 ? '' : 's'}`;
}
