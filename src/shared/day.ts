/**
 * Date + week helpers for Read the Room.
 *
 * The game's "day" is always a UTC calendar day. Every function here is pure and
 * timezone-independent: the caller passes in a Date (or a day key string), so
 * tests can pin any moment without touching the machine clock.
 */

export const MS_PER_DAY = 86_400_000;

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** `2026-12-09` for the UTC day that contains `date`. */
export function dayKeyFrom(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parse a day key to the UTC midnight that starts that day. */
export function parseDayKey(key: string): Date {
  if (!DAY_KEY_RE.test(key)) {
    throw new Error(`Invalid day key: ${key}`);
  }
  const [y, m, d] = key.split('-').map((part) => Number(part));
  const date = new Date(Date.UTC(y as number, (m as number) - 1, d as number));
  if (dayKeyFrom(date) !== key) {
    throw new Error(`Invalid day key: ${key}`);
  }
  return date;
}

export function isDayKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DAY_KEY_RE.test(value)) return false;
  try {
    parseDayKey(value);
    return true;
  } catch {
    return false;
  }
}

/** Shift a day key by `days` (may be negative). */
export function addDays(key: string, days: number): string {
  const date = parseDayKey(key);
  return dayKeyFrom(new Date(date.getTime() + days * MS_PER_DAY));
}

/** Whole days between two day keys (`b - a`). */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseDayKey(b).getTime() - parseDayKey(a).getTime()) / MS_PER_DAY);
}

/** Epoch ms of the next UTC midnight strictly after `from`. */
export function nextUtcMidnight(from: Date): number {
  const start = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  return start + MS_PER_DAY;
}

/**
 * ISO-8601 week key, used for weekly leaderboards: `2026-W50`.
 * Weeks start on Monday; the week containing Jan 4 is always week 1.
 */
export function isoWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7; // Sunday -> 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum); // Thursday of this ISO week
  const isoYear = d.getUTCFullYear();
  const yearStart = Date.UTC(isoYear, 0, 1);
  const week = Math.floor((d.getTime() - yearStart) / MS_PER_DAY / 7) + 1;
  return `${isoYear}-W${String(week).padStart(2, '0')}`;
}

/** First (Monday) UTC day key of an ISO week key. */
export function isoWeekStart(weekKey: string): string {
  const match = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!match) throw new Error(`Invalid week key: ${weekKey}`);
  const year = Number(match[1]);
  const week = Number(match[2]);
  const jan4 = Date.UTC(year, 0, 4);
  const jan4Day = new Date(jan4).getUTCDay() || 7;
  const week1Monday = jan4 - (jan4Day - 1) * MS_PER_DAY;
  return dayKeyFrom(new Date(week1Monday + (week - 1) * 7 * MS_PER_DAY));
}

const MONTHS = [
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
] as const;

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** `Wednesday, December 9` — used on the start screen. */
export function formatDayLabel(key: string): string {
  const date = parseDayKey(key);
  return `${WEEKDAYS[date.getUTCDay()]}, ${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

/** `Wed` — used in the weekly strip. */
export function weekdayShort(key: string): string {
  return (WEEKDAYS[parseDayKey(key).getUTCDay()] as string).slice(0, 3);
}

/** Split remaining milliseconds into a `HH:MM:SS`-ish countdown object. */
export function countdownParts(msRemaining: number): {
  hours: number;
  minutes: number;
  seconds: number;
  label: string;
} {
  const total = Math.max(0, Math.floor(msRemaining / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    hours,
    minutes,
    seconds,
    label: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
  };
}

/** Number of UTC days since the game epoch (2026-01-01), used for content rotation. */
export function dayIndex(key: string): number {
  return daysBetween('2026-01-01', key);
}
