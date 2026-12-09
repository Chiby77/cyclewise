/**
 * Small, dependency-free date helpers that work on local calendar days.
 *
 * All health data is keyed by a local "date key" in the form `yyyy-MM-dd`.
 * Working with keys (instead of Date objects) avoids the classic timezone bug
 * where `new Date('2026-03-01')` is parsed as UTC midnight and lands on the
 * previous day for users west of Greenwich.
 */

export type DateKey = string;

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

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toKey(d: Date): DateKey {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function isValidKey(key: unknown): key is DateKey {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = fromKey(key);
  return toKey(d) === key;
}

export function todayKey(now: Date = new Date()): DateKey {
  return toKey(now);
}

export function makeKey(year: number, monthIndex: number, day: number): DateKey {
  return toKey(new Date(year, monthIndex, day));
}

export function addDaysKey(key: DateKey, days: number): DateKey {
  const d = fromKey(key);
  d.setDate(d.getDate() + days);
  return toKey(d);
}

/** Whole calendar days from `a` to `b` (positive when b is after a). */
export function diffDays(a: DateKey, b: DateKey): number {
  const da = fromKey(a);
  const db = fromKey(b);
  // Use UTC to neutralise daylight-saving shifts.
  const ua = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
  const ub = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate());
  return Math.round((ub - ua) / MS_PER_DAY);
}

export function compareKeys(a: DateKey, b: DateKey): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isBetween(key: DateKey, start: DateKey, end: DateKey): boolean {
  return key >= start && key <= end;
}

export function minKey(a: DateKey, b: DateKey): DateKey {
  return a <= b ? a : b;
}

export function maxKey(a: DateKey, b: DateKey): DateKey {
  return a >= b ? a : b;
}

export function rangeKeys(start: DateKey, end: DateKey): DateKey[] {
  const out: DateKey[] = [];
  let cur = start;
  let guard = 0;
  while (cur <= end && guard < 3660) {
    out.push(cur);
    cur = addDaysKey(cur, 1);
    guard += 1;
  }
  return out;
}

export function startOfWeekKey(key: DateKey, weekStartsOn: 0 | 1 = 1): DateKey {
  const d = fromKey(key);
  const dow = d.getDay();
  const delta = (dow - weekStartsOn + 7) % 7;
  return addDaysKey(key, -delta);
}

export function monthGrid(year: number, monthIndex: number, weekStartsOn: 0 | 1 = 1): (DateKey | null)[][] {
  const first = new Date(year, monthIndex, 1);
  const offset = (first.getDay() - weekStartsOn + 7) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: (DateKey | null)[] = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(makeKey(year, monthIndex, day));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (DateKey | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function weekdayLabels(weekStartsOn: 0 | 1 = 1): string[] {
  return [...WEEKDAYS_SHORT.slice(weekStartsOn), ...WEEKDAYS_SHORT.slice(0, weekStartsOn)];
}

export function dayOfMonth(key: DateKey): number {
  return Number(key.slice(8, 10));
}

export function weekdayShort(key: DateKey): string {
  return WEEKDAYS_SHORT[fromKey(key).getDay()];
}

export function monthLabel(year: number, monthIndex: number): string {
  return `${MONTHS_LONG[monthIndex]} ${year}`;
}

/** "12 Mar" */
export function formatShort(key: DateKey): string {
  const d = fromKey(key);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

/** "12 Mar 2026" */
export function formatMedium(key: DateKey): string {
  const d = fromKey(key);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Thursday, 12 March" */
export function formatLong(key: DateKey): string {
  const d = fromKey(key);
  const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()];
  return `${weekday}, ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;
}

/** "Today", "Yesterday", "Tomorrow" or "12 Mar". */
export function formatRelative(key: DateKey, today: DateKey = todayKey()): string {
  const delta = diffDays(today, key);
  if (delta === 0) return 'Today';
  if (delta === -1) return 'Yesterday';
  if (delta === 1) return 'Tomorrow';
  return formatShort(key);
}

export function pluralDays(n: number): string {
  return `${n} day${n === 1 ? '' : 's'}`;
}
