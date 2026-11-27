import { describe, expect, it } from 'vitest';
import {
  addDays,
  countdownParts,
  dayIndex,
  dayKeyFrom,
  daysBetween,
  formatDayLabel,
  isDayKey,
  isoWeekKey,
  isoWeekStart,
  nextUtcMidnight,
  parseDayKey,
  weekdayShort,
} from '../src/shared/day';

describe('day keys are UTC calendar days', () => {
  it('formats a UTC instant as yyyy-mm-dd', () => {
    expect(dayKeyFrom(new Date('2026-12-09T00:00:00Z'))).toBe('2026-12-09');
    expect(dayKeyFrom(new Date('2026-12-09T23:59:59Z'))).toBe('2026-12-09');
  });

  it('rolls over exactly at UTC midnight, not local midnight', () => {
    expect(dayKeyFrom(new Date('2026-12-09T23:59:59.999Z'))).toBe('2026-12-09');
    expect(dayKeyFrom(new Date('2026-12-10T00:00:00.000Z'))).toBe('2026-12-10');
  });

  it('parses a day key back to UTC midnight', () => {
    expect(parseDayKey('2026-12-09').toISOString()).toBe('2026-12-09T00:00:00.000Z');
  });

  it('rejects impossible and malformed day keys', () => {
    expect(() => parseDayKey('2026-02-30')).toThrow();
    expect(() => parseDayKey('09-12-2026')).toThrow();
    expect(isDayKey('2026-02-30')).toBe(false);
    expect(isDayKey('2026-02-28')).toBe(true);
    expect(isDayKey(2026)).toBe(false);
  });

  it('shifts days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(daysBetween('2026-12-01', '2026-12-31')).toBe(30);
  });

  it('computes the next UTC midnight for the post countdown', () => {
    const next = nextUtcMidnight(new Date('2026-12-09T22:15:00Z'));
    expect(new Date(next).toISOString()).toBe('2026-12-10T00:00:00.000Z');
  });

  it('computes ISO week keys with Monday starts and year edges', () => {
    expect(isoWeekKey(new Date('2026-12-09T12:00:00Z'))).toBe('2026-W50');
    expect(isoWeekKey(new Date('2027-01-01T00:00:00Z'))).toBe('2026-W53');
    expect(isoWeekKey(new Date('2024-12-30T00:00:00Z'))).toBe('2025-W01');
    expect(isoWeekStart('2026-W50')).toBe('2026-12-07');
    expect(isoWeekStart('2027-W01')).toBe('2027-01-04');
  });

  it('labels days for the start screen', () => {
    expect(formatDayLabel('2026-12-09')).toBe('Wednesday, December 9');
    expect(weekdayShort('2026-12-09')).toBe('Wed');
  });

  it('counts a stable day index from the game epoch', () => {
    expect(dayIndex('2026-01-01')).toBe(0);
    expect(dayIndex('2026-12-09')).toBe(342);
    expect(dayIndex('2025-12-31')).toBe(-1);
  });

  it('renders a padded countdown that never goes negative', () => {
    expect(countdownParts(3_723_000).label).toBe('01:02:03');
    expect(countdownParts(0).label).toBe('00:00:00');
    expect(countdownParts(-5000).label).toBe('00:00:00');
  });
});
