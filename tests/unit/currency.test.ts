import { afterEach, describe, expect, it } from 'vitest';

import {
  calculateSubtotalIdr,
  describeMonetaryFailure,
  formatIdr,
  isValidIdrAmount,
  tryFormatIdr,
} from '../../src/lib/currency';

const originalNumberFormat = Object.getOwnPropertyDescriptor(Intl, 'NumberFormat');

function overrideNumberFormat(replacement: unknown): void {
  Object.defineProperty(Intl, 'NumberFormat', {
    value: replacement,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  if (originalNumberFormat) Object.defineProperty(Intl, 'NumberFormat', originalNumberFormat);
});

describe('currency — IDR formatting contract (§12.6, BR-031)', () => {
  it('formats the accepted examples exactly', () => {
    expect(formatIdr(2_400_000)).toBe('IDR 2,400,000');
    expect(formatIdr(4_200_000)).toBe('IDR 4,200,000');
    expect(formatIdr(12_600_000)).toBe('IDR 12,600,000');
    expect(formatIdr(58_800_000)).toBe('IDR 58,800,000');
  });

  it('groups thousands with commas and never abbreviates', () => {
    expect(formatIdr(0)).toBe('IDR 0');
    expect(formatIdr(999)).toBe('IDR 999');
    expect(formatIdr(1_000)).toBe('IDR 1,000');
    expect(formatIdr(1_000_000)).toBe('IDR 1,000,000');
    expect(formatIdr(1_234_567_890)).toBe('IDR 1,234,567,890');
  });

  it('rejects every documented non-conforming presentation input', () => {
    const rejected = ['Rp2.400.000', 'IDR 2.400.000', 'IDR 2,400,000.00', '2.4M IDR', 'IDR 2.4M', '', '2400000'];
    for (const value of rejected) {
      expect(tryFormatIdr(value), value).toEqual({ ok: false, reason: 'not-a-number' });
      expect(() => formatIdr(value), value).toThrow(RangeError);
    }
  });

  it('rejects fractional, negative, non-finite and unsafe amounts (BR-032)', () => {
    expect(tryFormatIdr(2_400_000.5)).toEqual({ ok: false, reason: 'fractional' });
    expect(tryFormatIdr(-1)).toEqual({ ok: false, reason: 'negative' });
    expect(tryFormatIdr(Number.NaN)).toEqual({ ok: false, reason: 'not-a-number' });
    expect(tryFormatIdr(Number.POSITIVE_INFINITY)).toEqual({ ok: false, reason: 'not-finite' });
    expect(tryFormatIdr(Number.MAX_SAFE_INTEGER + 2)).toEqual({ ok: false, reason: 'unsafe' });
    expect(isValidIdrAmount(Number.MAX_SAFE_INTEGER)).toBe(true);
    expect(isValidIdrAmount(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
  });

  it('describes every failure reason for accessible messaging', () => {
    for (const reason of ['not-a-number', 'not-finite', 'negative', 'fractional', 'unsafe', 'overflow'] as const) {
      expect(describeMonetaryFailure(reason).length).toBeGreaterThan(0);
    }
  });
});

describe('currency — locale independence (BR-031, §12.7)', () => {
  it('never calls Intl.NumberFormat', () => {
    let called = false;
    overrideNumberFormat(function NumberFormatSpy(): never {
      called = true;
      throw new Error('Intl.NumberFormat must not be used to format SEREIN money');
    });
    expect(formatIdr(2_400_000)).toBe('IDR 2,400,000');
    expect(called).toBe(false);
  });

  const locales: ReadonlyArray<{ locale: string; nativeOutput: string }> = [
    { locale: 'id-ID', nativeOutput: 'Rp2.400.000' },
    { locale: 'en-US', nativeOutput: 'IDR 2,400,000.00' },
    { locale: 'de-DE', nativeOutput: '2.400.000' },
    { locale: 'fr-FR', nativeOutput: '2 400 000' },
  ];

  for (const { locale, nativeOutput } of locales) {
    it(`remains "IDR 2,400,000" when the visitor locale is ${locale}`, () => {
      overrideNumberFormat(function LocaleNumberFormat(): { format: () => string } {
        return { format: () => nativeOutput };
      });
      expect(formatIdr(2_400_000)).toBe('IDR 2,400,000');
      // The stubbed locale output is what a locale-dependent formatter would have shown.
      expect(nativeOutput).not.toBe('IDR 2,400,000');
    });
  }
});

describe('currency — illustrative subtotal (BR-014)', () => {
  it('multiplies the nightly rate by valid nights', () => {
    expect(calculateSubtotalIdr(2_400_000, 2)).toEqual({
      ok: true,
      amount: 4_800_000,
      formatted: 'IDR 4,800,000',
    });
    expect(calculateSubtotalIdr(4_200_000, 3)).toEqual({
      ok: true,
      amount: 12_600_000,
      formatted: 'IDR 12,600,000',
    });
    expect(calculateSubtotalIdr(2_400_000, 14)).toEqual({
      ok: true,
      amount: 33_600_000,
      formatted: 'IDR 33,600,000',
    });
    expect(calculateSubtotalIdr(4_200_000, 14)).toEqual({
      ok: true,
      amount: 58_800_000,
      formatted: 'IDR 58,800,000',
    });
  });

  it('rejects unsafe operands and unsafe products', () => {
    expect(calculateSubtotalIdr(-1, 2)).toEqual({ ok: false, reason: 'negative' });
    expect(calculateSubtotalIdr(2_400_000.5, 2)).toEqual({ ok: false, reason: 'fractional' });
    expect(calculateSubtotalIdr(Number.POSITIVE_INFINITY, 2)).toEqual({ ok: false, reason: 'not-finite' });
    expect(calculateSubtotalIdr(Number.MAX_SAFE_INTEGER, 2)).toEqual({ ok: false, reason: 'overflow' });
    expect(calculateSubtotalIdr(2_400_000, -1)).toEqual({ ok: false, reason: 'not-a-number' });
    expect(calculateSubtotalIdr(2_400_000, 1.5)).toEqual({ ok: false, reason: 'not-a-number' });
  });
});
