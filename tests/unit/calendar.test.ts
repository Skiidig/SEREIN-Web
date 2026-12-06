import { describe, expect, it } from 'vitest';

import {
  addCalendarMonthsClamped,
  addCivilDays,
  compareCivilDates,
  createCivilDate,
  daysInMonth,
  differenceInCalendarNights,
  formatHumanDate,
  formatIsoDate,
  fromEpochDay,
  isLeapYear,
  isValidCivilDate,
  parseIsoDate,
  toEpochDay,
} from '../../src/lib/calendar';

describe('calendar — leap years and month lengths', () => {
  it('identifies Gregorian leap years including century rules', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2028)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(1900)).toBe(false); // divisible by 100, not 400
    expect(isLeapYear(2000)).toBe(true); // divisible by 400
  });

  it('returns the correct number of days per month', () => {
    expect(daysInMonth(2026, 1)).toBe(31);
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2026, 4)).toBe(30);
    expect(daysInMonth(2026, 12)).toBe(31);
    expect(daysInMonth(2026, 13)).toBe(0);
  });
});

describe('calendar — strict ISO parsing (BR-037)', () => {
  it('accepts strictly zero-padded calendar dates', () => {
    expect(parseIsoDate('2026-12-05')).toEqual({ year: 2026, month: 12, day: 5 });
    expect(parseIsoDate('2028-02-29')).toEqual({ year: 2028, month: 2, day: 29 });
  });

  it('rejects non-padded or partial shapes instead of repairing them', () => {
    for (const value of ['2026-2-5', '2026-12-5', '26-12-05', '2026/12/05', '2026-12-05T00:00:00Z', '']) {
      expect(parseIsoDate(value), value).toBeNull();
    }
  });

  it('rejects impossible dates without rolling them over', () => {
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('2027-02-29')).toBeNull();
    expect(parseIsoDate('2026-04-31')).toBeNull();
    expect(parseIsoDate('2026-13-01')).toBeNull();
    expect(parseIsoDate('2026-00-10')).toBeNull();
    expect(parseIsoDate('0000-01-01')).toBeNull();
  });

  it('rejects non-string input', () => {
    expect(parseIsoDate(undefined)).toBeNull();
    expect(parseIsoDate(null)).toBeNull();
    expect(parseIsoDate(20261205)).toBeNull();
  });

  it('round-trips format and parse', () => {
    const date = createCivilDate(2026, 12, 5);
    expect(date).not.toBeNull();
    expect(formatIsoDate(date!)).toBe('2026-12-05');
    expect(parseIsoDate(formatIsoDate(date!))).toEqual(date);
  });

  it('formats human dates deterministically', () => {
    expect(formatHumanDate({ year: 2026, month: 12, day: 5 })).toBe('5 December 2026');
    expect(formatHumanDate({ year: 2029, month: 2, day: 28 })).toBe('28 February 2029');
  });
});

describe('calendar — civil date validation', () => {
  it('validates structure, ranges and real calendar existence', () => {
    expect(isValidCivilDate({ year: 2026, month: 12, day: 5 })).toBe(true);
    expect(isValidCivilDate({ year: 2026, month: 2, day: 29 })).toBe(false);
    expect(isValidCivilDate({ year: 2026, month: 0, day: 1 })).toBe(false);
    expect(isValidCivilDate({ year: 2026, month: 1, day: 0 })).toBe(false);
    expect(isValidCivilDate({ year: 2026.5, month: 1, day: 1 })).toBe(false);
    expect(isValidCivilDate(null)).toBe(false);
    expect(isValidCivilDate('2026-12-05')).toBe(false);
  });

  it('compares chronologically', () => {
    expect(compareCivilDates({ year: 2026, month: 12, day: 5 }, { year: 2026, month: 12, day: 6 })).toBe(-1);
    expect(compareCivilDates({ year: 2027, month: 1, day: 1 }, { year: 2026, month: 12, day: 31 })).toBe(1);
    expect(compareCivilDates({ year: 2026, month: 5, day: 5 }, { year: 2026, month: 5, day: 5 })).toBe(0);
    expect(compareCivilDates({ year: 2026, month: 6, day: 1 }, { year: 2026, month: 5, day: 31 })).toBe(1);
  });
});

describe('calendar — epoch-day arithmetic is exact', () => {
  it('anchors 1970-01-01 at day zero', () => {
    expect(toEpochDay({ year: 1970, month: 1, day: 1 })).toBe(0);
    expect(fromEpochDay(0)).toEqual({ year: 1970, month: 1, day: 1 });
  });

  it('round-trips across leap years and century boundaries', () => {
    for (const iso of ['1899-12-31', '1900-03-01', '1999-12-31', '2000-02-29', '2026-12-05', '2028-02-29', '2100-03-01']) {
      const date = parseIsoDate(iso)!;
      expect(fromEpochDay(toEpochDay(date)), iso).toEqual(date);
    }
  });

  it('adds days across month, year and leap boundaries', () => {
    expect(formatIsoDate(addCivilDays({ year: 2026, month: 12, day: 31 }, 1)!)).toBe('2027-01-01');
    expect(formatIsoDate(addCivilDays({ year: 2028, month: 2, day: 28 }, 1)!)).toBe('2028-02-29');
    expect(formatIsoDate(addCivilDays({ year: 2028, month: 2, day: 29 }, 1)!)).toBe('2028-03-01');
    expect(formatIsoDate(addCivilDays({ year: 2027, month: 2, day: 28 }, 1)!)).toBe('2027-03-01');
    expect(addCivilDays({ year: 2026, month: 12, day: 5 }, 1.5)).toBeNull();
  });

  it('counts calendar nights across month, year and leap-day boundaries', () => {
    expect(
      differenceInCalendarNights({ year: 2026, month: 12, day: 30 }, { year: 2027, month: 1, day: 3 }),
    ).toBe(4);
    expect(
      differenceInCalendarNights({ year: 2028, month: 2, day: 27 }, { year: 2028, month: 3, day: 2 }),
    ).toBe(4);
    expect(
      differenceInCalendarNights({ year: 2027, month: 2, day: 27 }, { year: 2027, month: 3, day: 2 }),
    ).toBe(3);
  });
});

describe('calendar — calendar-month window arithmetic (BR-028)', () => {
  it('adds twelve calendar months for the reference PRD date', () => {
    expect(addCalendarMonthsClamped({ year: 2026, month: 12, day: 5 }, 12)).toEqual({
      year: 2027,
      month: 12,
      day: 5,
    });
  });

  it('clamps month-end instead of overflowing into the next month', () => {
    expect(addCalendarMonthsClamped({ year: 2026, month: 1, day: 31 }, 1)).toEqual({
      year: 2026,
      month: 2,
      day: 28,
    });
    expect(addCalendarMonthsClamped({ year: 2028, month: 1, day: 31 }, 1)).toEqual({
      year: 2028,
      month: 2,
      day: 29,
    });
    // PRD 12.8: 29 February 2028 + 12 months = 28 February 2029.
    expect(addCalendarMonthsClamped({ year: 2028, month: 2, day: 29 }, 12)).toEqual({
      year: 2029,
      month: 2,
      day: 28,
    });
  });

  it('is not a fixed 365-day interval', () => {
    // From 5 December 2027, twelve calendar months lands on 5 December 2028,
    // while 365 days lands a day earlier because February 2028 has 29 days.
    const reference = { year: 2027, month: 12, day: 5 };
    expect(formatIsoDate(addCalendarMonthsClamped(reference, 12)!)).toBe('2028-12-05');
    expect(formatIsoDate(addCivilDays(reference, 365)!)).toBe('2028-12-04');
  });

  it('handles year rollover and rejects unusable input', () => {
    expect(addCalendarMonthsClamped({ year: 2026, month: 11, day: 30 }, 2)).toEqual({
      year: 2027,
      month: 1,
      day: 30,
    });
    // Negative offsets are valid calendar arithmetic.
    expect(addCalendarMonthsClamped({ year: 2026, month: 1, day: 1 }, -1)).toEqual({
      year: 2025,
      month: 12,
      day: 1,
    });
    expect(addCalendarMonthsClamped({ year: 9999, month: 12, day: 31 }, 12)).toBeNull();
    expect(addCalendarMonthsClamped({ year: 2026, month: 1, day: 1 }, 1.5)).toBeNull();
    expect(addCalendarMonthsClamped({ year: 2026, month: 1, day: 1 }, Number.NaN)).toBeNull();
  });
});
