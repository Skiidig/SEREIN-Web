import { describe, expect, it } from 'vitest';

import { createPropertyClock, getPropertyDate, isValidTimeZone } from '../../src/lib/property-time';

const MAKASSAR = 'Asia/Makassar';

describe('property time — IANA timezone handling (BR-012)', () => {
  it('accepts valid IANA identifiers and rejects everything else', () => {
    expect(isValidTimeZone(MAKASSAR)).toBe(true);
    expect(isValidTimeZone('Asia/Jakarta')).toBe(true);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
    expect(isValidTimeZone('Asia/Makassar ')).toBe(false);
    expect(isValidTimeZone(123)).toBe(false);
    expect(isValidTimeZone(null)).toBe(false);
  });
});

describe('property time — property-date determination', () => {
  it('resolves the property date at UTC+08:00 boundaries', () => {
    // 17:30 UTC on 4 December is 01:30 on 5 December in Makassar.
    expect(getPropertyDate(new Date('2026-12-04T17:30:00Z'), MAKASSAR)).toEqual({
      year: 2026,
      month: 12,
      day: 5,
    });
    // 15:59:59 UTC is 23:59:59 the same local day.
    expect(getPropertyDate(new Date('2026-12-05T15:59:59Z'), MAKASSAR)).toEqual({
      year: 2026,
      month: 12,
      day: 5,
    });
    // One second later the property date has advanced.
    expect(getPropertyDate(new Date('2026-12-05T16:00:00Z'), MAKASSAR)).toEqual({
      year: 2026,
      month: 12,
      day: 6,
    });
  });

  it('differs from the visitor timezone for the same instant (12.7)', () => {
    const instant = new Date('2026-12-05T02:00:00Z');
    expect(getPropertyDate(instant, MAKASSAR)).toEqual({ year: 2026, month: 12, day: 5 });
    // A visitor in Los Angeles is still on 4 December at this instant.
    expect(getPropertyDate(instant, 'America/Los_Angeles')).toEqual({ year: 2026, month: 12, day: 4 });
    // A visitor in Auckland has already reached 5 December 15:00.
    expect(getPropertyDate(instant, 'Pacific/Auckland')).toEqual({ year: 2026, month: 12, day: 5 });
  });

  it('handles year boundaries in the property timezone', () => {
    expect(getPropertyDate(new Date('2026-12-31T16:00:00Z'), MAKASSAR)).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
  });

  it('returns null for an invalid instant or unknown timezone', () => {
    expect(getPropertyDate(new Date(Number.NaN), MAKASSAR)).toBeNull();
    expect(getPropertyDate(new Date('2026-12-05T00:00:00Z'), 'Not/AZone')).toBeNull();
  });

  it('supports an injected clock for controlled reference dates (12.5)', () => {
    const clock = createPropertyClock(MAKASSAR, () => new Date('2026-12-04T17:30:00Z'));
    expect(clock()).toEqual({ year: 2026, month: 12, day: 5 });
    expect(clock()).toEqual({ year: 2026, month: 12, day: 5 });

    const advanced = createPropertyClock(MAKASSAR, () => new Date('2026-12-05T16:00:00Z'));
    expect(advanced()).toEqual({ year: 2026, month: 12, day: 6 });
  });
});
