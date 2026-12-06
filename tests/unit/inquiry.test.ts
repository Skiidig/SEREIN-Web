import { afterEach, describe, expect, it } from 'vitest';

import { SEREIN_CONFIG } from '../../src/config/serein.config';
import type { SereinConfig } from '../../src/config/serein.config';
import { addCalendarMonthsClamped, formatIsoDate, parseIsoDate } from '../../src/lib/calendar';
import type { CivilDate } from '../../src/lib/calendar';
import { evaluateInquiry, findCapacitySuggestion, parseGuestCount, reconcileSummary, resolvePreferences } from '../../src/lib/inquiry';
import type { InquiryEvaluation, RawInquiryInput } from '../../src/lib/inquiry';
import { getPropertyDate } from '../../src/lib/property-time';
import { resolveAccommodationParam } from '../../src/lib/stay-params';

/** PRD §12.8 reference date: 5 December 2026. */
const REFERENCE: CivilDate = { year: 2026, month: 12, day: 5 };

function evaluate(
  overrides: Partial<RawInquiryInput> = {},
  referenceDate: CivilDate = REFERENCE,
  config: SereinConfig = SEREIN_CONFIG,
): InquiryEvaluation {
  return evaluateInquiry(
    {
      accommodationId: 'garden-suite',
      checkIn: '2026-12-10',
      checkOut: '2026-12-12',
      guests: '2',
      preferences: [],
      ...overrides,
    },
    { referenceDate, config },
  );
}

function rejected(result: InquiryEvaluation) {
  if (result.ok) throw new Error('Expected the selection to be rejected, but an itinerary was produced.');
  return result;
}

function accepted(result: InquiryEvaluation) {
  if (!result.ok) {
    throw new Error(`Expected a valid itinerary, got: ${result.issues.map((issue) => issue.code).join(', ')}`);
  }
  return result.itinerary;
}

function codesOf(result: InquiryEvaluation): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.code);
}

function ruleIdsOf(result: InquiryEvaluation): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.ruleId);
}

// ---------------------------------------------------------------------------
// §12.7 — mandatory business-rule verification scenarios
// ---------------------------------------------------------------------------

describe('§12.7 — valid stays and illustrative pricing', () => {
  it('Garden Suite, 2 guests, 2 nights — valid; IDR 4,800,000', () => {
    const itinerary = accepted(evaluate());
    expect(itinerary.accommodationId).toBe('garden-suite');
    expect(itinerary.nights).toBe(2);
    expect(itinerary.guests).toBe(2);
    expect(itinerary.nightlyRateIdr).toBe(2_400_000);
    expect(itinerary.subtotalIdr).toBe(4_800_000);
    expect(itinerary.formattedNightlyRate).toBe('IDR 2,400,000');
    expect(itinerary.formattedSubtotal).toBe('IDR 4,800,000');
  });

  it('Pool Residence, 4 guests, 3 nights — valid; IDR 12,600,000', () => {
    const itinerary = accepted(
      evaluate({
        accommodationId: 'pool-residence',
        checkIn: '2026-12-10',
        checkOut: '2026-12-13',
        guests: '4',
      }),
    );
    expect(itinerary.nights).toBe(3);
    expect(itinerary.subtotalIdr).toBe(12_600_000);
    expect(itinerary.formattedSubtotal).toBe('IDR 12,600,000');
  });

  it('Garden Suite, 14 nights, valid occupancy — valid; IDR 33,600,000', () => {
    const itinerary = accepted(evaluate({ checkIn: '2026-12-10', checkOut: '2026-12-24' }));
    expect(itinerary.nights).toBe(14);
    expect(itinerary.formattedSubtotal).toBe('IDR 33,600,000');
  });

  it('Pool Residence, 14 nights, valid occupancy — valid; IDR 58,800,000', () => {
    const itinerary = accepted(
      evaluate({ accommodationId: 'pool-residence', checkIn: '2026-12-10', checkOut: '2026-12-24', guests: '4' }),
    );
    expect(itinerary.nights).toBe(14);
    expect(itinerary.formattedSubtotal).toBe('IDR 58,800,000');
  });

  it('Check-in equal to the current property date — valid if remaining rules pass', () => {
    const itinerary = accepted(evaluate({ checkIn: '2026-12-05', checkOut: '2026-12-07' }));
    expect(itinerary.checkInIso).toBe('2026-12-05');
    expect(itinerary.checkInLabel).toBe('5 December 2026');
  });
});

describe('§12.7 — occupancy rejection and guidance', () => {
  it('Garden Suite, 3 guests, 2 nights — rejected; suggests Pool Residence', () => {
    const result = rejected(evaluate({ guests: '3' }));
    expect(codesOf(result)).toContain('guests-exceed-capacity');
    expect(ruleIdsOf(result)).toContain('BR-004');
    expect(result.suggestedAccommodationId).toBe('pool-residence');
    expect(result.issues[0]?.message).toContain('Garden Suite accommodates up to 2 guests');
    expect(result.issues[0]?.guidance).toContain('Pool Residence accommodates up to 4 guests');
  });

  it('Pool Residence, 5 guests — rejected with no single-unit alternative', () => {
    const result = rejected(evaluate({ accommodationId: 'pool-residence', guests: '5' }));
    expect(codesOf(result)).toContain('guests-exceed-capacity');
    expect(result.suggestedAccommodationId).toBeNull();
  });

  it('does not silently reduce an unsupported guest count (BR-021)', () => {
    const result = rejected(evaluate({ guests: '3' }));
    expect(codesOf(result)).toContain('guests-exceed-capacity');
    // No itinerary exists, so no reduced guest count can leak into a summary.
    expect('itinerary' in result).toBe(false);
  });

  it('suggests the smallest accommodation that fits', () => {
    expect(findCapacitySuggestion(1)?.id).toBe('garden-suite');
    expect(findCapacitySuggestion(2)?.id).toBe('garden-suite');
    expect(findCapacitySuggestion(3)?.id).toBe('pool-residence');
    expect(findCapacitySuggestion(4)?.id).toBe('pool-residence');
    expect(findCapacitySuggestion(5)).toBeNull();
  });

  it('rejects zero, negative and fractional guest counts', () => {
    for (const guests of ['0', '-1', '2.5', '1e2', 'two', 0, -2, 2.5]) {
      const result = rejected(evaluate({ guests }));
      expect(ruleIdsOf(result), String(guests)).toContain('BR-003');
    }
    expect(parseGuestCount('0')).toEqual({ ok: false, code: 'guests-not-positive' });
    expect(parseGuestCount('2.5')).toEqual({ ok: false, code: 'guests-invalid' });
    expect(parseGuestCount('')).toEqual({ ok: false, code: 'guests-required' });
    expect(parseGuestCount(' 3 ')).toEqual({ ok: true, guests: 3 });
  });
});

describe('§12.7 — stay duration boundaries (BR-013, BR-026, BR-030)', () => {
  it('rejects a 1-night stay for every accommodation', () => {
    for (const accommodation of SEREIN_CONFIG.accommodations) {
      const result = rejected(
        evaluate({ accommodationId: accommodation.id, checkIn: '2026-12-10', checkOut: '2026-12-11', guests: '1' }),
      );
      expect(codesOf(result), accommodation.id).toContain('stay-too-short');
      expect(ruleIdsOf(result), accommodation.id).toContain('BR-013');
    }
  });

  it('rejects a 15-night stay for every accommodation', () => {
    for (const accommodation of SEREIN_CONFIG.accommodations) {
      const result = rejected(
        evaluate({ accommodationId: accommodation.id, checkIn: '2026-12-10', checkOut: '2026-12-25', guests: '1' }),
      );
      expect(codesOf(result), accommodation.id).toContain('stay-too-long');
      expect(ruleIdsOf(result), accommodation.id).toContain('BR-026');
    }
  });

  it('accepts both inclusive duration boundaries', () => {
    expect(accepted(evaluate({ checkIn: '2026-12-10', checkOut: '2026-12-12' })).nights).toBe(2);
    expect(accepted(evaluate({ checkIn: '2026-12-10', checkOut: '2026-12-24' })).nights).toBe(14);
  });

  it('rejects an extremely large stay duration before subtotal acceptance', () => {
    const result = rejected(evaluate({ checkIn: '2026-12-10', checkOut: '2036-12-10' }));
    expect(codesOf(result)).toContain('stay-too-long');
    expect(codesOf(result)).not.toContain('subtotal-unsafe');
    expect('itinerary' in result).toBe(false);
  });

  it('rejects check-out equal to check-in', () => {
    const result = rejected(evaluate({ checkIn: '2026-12-10', checkOut: '2026-12-10' }));
    expect(codesOf(result)).toContain('check-out-not-after-check-in');
    expect(ruleIdsOf(result)).toContain('BR-002');
  });

  it('rejects check-out before check-in', () => {
    const result = rejected(evaluate({ checkIn: '2026-12-10', checkOut: '2026-12-09' }));
    expect(codesOf(result)).toContain('check-out-not-after-check-in');
  });

  it('calculates calendar nights across a month and year boundary', () => {
    const itinerary = accepted(evaluate({ checkIn: '2026-12-30', checkOut: '2027-01-03' }));
    expect(itinerary.nights).toBe(4);
    expect(itinerary.formattedSubtotal).toBe('IDR 9,600,000');
  });

  it('calculates calendar nights across a leap day', () => {
    const itinerary = accepted(
      evaluate({ checkIn: '2028-02-27', checkOut: '2028-03-02' }, { year: 2028, month: 2, day: 1 }),
    );
    expect(itinerary.nights).toBe(4);
  });
});

describe('§12.7 — check-in window boundaries (BR-001, BR-027, BR-028, BR-030)', () => {
  it('rejects a check-in before the current property date', () => {
    const result = rejected(evaluate({ checkIn: '2026-12-04', checkOut: '2026-12-06' }));
    expect(codesOf(result)).toContain('check-in-in-past');
    expect(result.issues[0]?.message).toContain('5 December 2026');
  });

  it('accepts a check-in at the exact advance-window boundary', () => {
    const itinerary = accepted(evaluate({ checkIn: '2027-12-05', checkOut: '2027-12-07' }));
    expect(itinerary.checkInIso).toBe('2027-12-05');
  });

  it('rejects a check-in one day beyond the advance-window boundary', () => {
    const result = rejected(evaluate({ checkIn: '2027-12-06', checkOut: '2027-12-08' }));
    expect(codesOf(result)).toContain('check-in-beyond-window');
    expect(ruleIdsOf(result)).toContain('BR-027');
  });

  it('accepts an eligible check-in whose check-out extends beyond the window (BR-029)', () => {
    const itinerary = accepted(evaluate({ checkIn: '2027-12-05', checkOut: '2027-12-19' }));
    expect(itinerary.nights).toBe(14);
    const windowBoundary = addCalendarMonthsClamped(REFERENCE, 12)!;
    expect(formatIsoDate(windowBoundary)).toBe('2027-12-05');
    expect(itinerary.checkOutIso).toBe('2027-12-19');
  });

  it('applies the window to check-in only, not to check-out', () => {
    // 14 nights from the boundary is accepted; it is not treated as 15 nights
    // of advance booking.
    expect(accepted(evaluate({ checkIn: '2027-12-05', checkOut: '2027-12-19' })).nights).toBe(14);
  });
});

describe('§12.7 — accommodation changes and revalidation (BR-019)', () => {
  it('revalidates capacity and pricing when Garden Suite is changed to Pool Residence', () => {
    const garden = accepted(evaluate({ guests: '2' }));
    expect(garden.subtotalIdr).toBe(4_800_000);

    const pool = accepted(evaluate({ accommodationId: 'pool-residence', guests: '2' }));
    expect(pool.subtotalIdr).toBe(8_400_000);
    expect(pool.formattedSubtotal).toBe('IDR 8,400,000');
    expect(pool.signature).not.toBe(garden.signature);
  });

  it('rejects Pool Residence → Garden Suite with 4 guests until corrected', () => {
    expect(accepted(evaluate({ accommodationId: 'pool-residence', guests: '4' })).guests).toBe(4);
    const result = rejected(evaluate({ accommodationId: 'garden-suite', guests: '4' }));
    expect(codesOf(result)).toContain('guests-exceed-capacity');
    expect(result.suggestedAccommodationId).toBe('pool-residence');
  });

  it('produces the correct subtotal and formatting after an accommodation change', () => {
    const itinerary = accepted(evaluate({ accommodationId: 'pool-residence', checkIn: '2026-12-10', checkOut: '2026-12-13' }));
    expect(itinerary.formattedNightlyRate).toBe('IDR 4,200,000');
    expect(itinerary.formattedSubtotal).toBe('IDR 12,600,000');
  });
});

describe('§12.7 — preferences (BR-016, BR-018)', () => {
  it('updates the itinerary when preferences change without changing the subtotal', () => {
    const base = accepted(evaluate({ preferences: [] }));
    const withPreference = accepted(evaluate({ preferences: ['airport-transfer'] }));

    expect(withPreference.subtotalIdr).toBe(base.subtotalIdr);
    expect(withPreference.formattedSubtotal).toBe(base.formattedSubtotal);
    expect(withPreference.preferences.map((preference) => preference.id)).toEqual(['airport-transfer']);
    expect(withPreference.signature).not.toBe(base.signature);
  });

  it('rejects preferences outside the predefined list', () => {
    const result = rejected(evaluate({ preferences: ['free-text-note'] }));
    expect(codesOf(result)).toContain('preference-unknown');
    expect(ruleIdsOf(result)).toContain('BR-016');
  });

  it('collapses duplicates and orders preferences by configuration', () => {
    const resolution = resolvePreferences(['wellness-experience', 'airport-transfer', 'airport-transfer']);
    expect(resolution.ok).toBe(true);
    if (resolution.ok) {
      expect(resolution.preferences.map((preference) => preference.id)).toEqual([
        'airport-transfer',
        'wellness-experience',
      ]);
    }
  });

  it('accepts all four approved preferences together', () => {
    const itinerary = accepted(
      evaluate({ preferences: ['airport-transfer', 'late-arrival', 'breakfast-preference', 'wellness-experience'] }),
    );
    expect(itinerary.preferences).toHaveLength(4);
    expect(itinerary.subtotalIdr).toBe(4_800_000);
  });
});

describe('§12.7 — itinerary disclosure integrity (BR-008, BR-009, BR-023, BR-024)', () => {
  it('never presents a booking, availability guarantee or final quote', () => {
    const itinerary = accepted(evaluate());
    expect(itinerary.bookingConfirmed).toBe(false);
    expect(itinerary.availabilityGuaranteed).toBe(false);
    expect(itinerary.finalQuote).toBe(false);
    expect(itinerary.units).toBe(1);
    expect(itinerary.pricingLabel).toBe('Illustrative accommodation subtotal');
  });
});

describe('§12.7 — summary invalidation (BR-020, BR-035)', () => {
  it('invalidates the previous summary when reviewed dates change', () => {
    const first = accepted(evaluate());
    const second = evaluate({ checkIn: '2026-12-11', checkOut: '2026-12-13' });
    const reconciliation = reconcileSummary(first, second);
    expect(reconciliation.invalidated).toBe(true);
    expect(reconciliation.itinerary?.signature).not.toBe(first.signature);
    expect(reconciliation.itinerary?.checkInIso).toBe('2026-12-11');
  });

  it('removes the previous valid subtotal when a selection becomes invalid', () => {
    const first = accepted(evaluate());
    const second = evaluate({ checkOut: '2026-12-11' }); // 1 night
    const reconciliation = reconcileSummary(first, second);
    expect(reconciliation.invalidated).toBe(true);
    expect(reconciliation.itinerary).toBeNull();
    expect(JSON.stringify(reconciliation)).not.toContain('4,800,000');
  });

  it('keeps an unchanged summary stable', () => {
    const first = accepted(evaluate());
    const reconciliation = reconcileSummary(first, evaluate());
    expect(reconciliation.invalidated).toBe(false);
    expect(reconciliation.itinerary).toBe(first);
  });

  it('re-evaluates date-dependent eligibility when the property date advances (BR-036)', () => {
    const input: Partial<RawInquiryInput> = { checkIn: '2026-12-05', checkOut: '2026-12-07' };
    const first = accepted(evaluate(input, REFERENCE));
    const later = evaluate(input, { year: 2026, month: 12, day: 6 });
    expect(later.ok).toBe(false);
    expect(codesOf(later)).toContain('check-in-in-past');
    expect(reconcileSummary(first, later).itinerary).toBeNull();
  });
});

describe('§12.7 — invalid input and untrusted state', () => {
  it('rejects an unsupported accommodation identifier', () => {
    const result = rejected(evaluate({ accommodationId: 'penthouse-suite' }));
    expect(codesOf(result)).toContain('accommodation-unknown');
    expect(ruleIdsOf(result)).toContain('BR-005');
  });

  it('rejects a missing accommodation', () => {
    expect(codesOf(rejected(evaluate({ accommodationId: '' })))).toContain('accommodation-required');
    expect(codesOf(rejected(evaluate({ accommodationId: null })))).toContain('accommodation-required');
  });

  it('rejects impossible or malformed date input without normalizing it', () => {
    for (const checkIn of ['2026-02-30', '2027-02-29', '2026-2-5', '2026/12/10', 'tomorrow', '2026-13-01']) {
      const result = rejected(evaluate({ checkIn }));
      expect(ruleIdsOf(result), checkIn).toContain('BR-037');
    }
    expect(codesOf(rejected(evaluate({ checkIn: '2026-02-30' })))).toContain('check-in-impossible');
    expect(codesOf(rejected(evaluate({ checkIn: '2026-2-5' })))).toContain('check-in-malformed');
    expect(codesOf(rejected(evaluate({ checkIn: '' })))).toContain('check-in-required');
  });

  it('recovers safely from invalid direct URL parameters', () => {
    expect(resolveAccommodationParam('garden-suite')).toEqual({
      accommodationId: 'garden-suite',
      rejected: false,
      raw: 'garden-suite',
    });
    expect(resolveAccommodationParam('penthouse')).toEqual({
      accommodationId: null,
      rejected: true,
      raw: 'penthouse',
    });
    expect(resolveAccommodationParam(null)).toEqual({ accommodationId: null, rejected: false, raw: null });
    expect(resolveAccommodationParam('   ')).toEqual({ accommodationId: null, rejected: false, raw: null });

    const result = rejected(evaluate({ accommodationId: 'penthouse' }));
    expect(result.issues[0]?.message).not.toContain('penthouse');
  });

  it('validates date-dependent input independently of any date picker (BR-033)', () => {
    // The engine receives a value a constrained picker would never emit.
    const result = rejected(evaluate({ checkIn: '2020-01-01', checkOut: '2020-01-03' }));
    expect(codesOf(result)).toContain('check-in-in-past');
  });
});

describe('§12.7 — monetary configuration safety (BR-032, BR-034)', () => {
  function configWith(mutate: (config: SereinConfig) => void): SereinConfig {
    const clone = structuredClone(SEREIN_CONFIG) as SereinConfig;
    mutate(clone);
    return clone;
  }

  it('rejects an invalid monetary configuration with no accepted itinerary', () => {
    for (const rate of [-1, 2_400_000.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const config = configWith((draft) => {
        (draft.accommodations[0] as { nightlyRateIdr: number }).nightlyRateIdr = rate;
      });
      const result = rejected(evaluate({}, REFERENCE, config));
      expect(codesOf(result), String(rate)).toContain('configuration-invalid');
      expect(ruleIdsOf(result), String(rate)).toContain('BR-034');
    }
  });

  it('rejects an unsafe integer subtotal', () => {
    const config = configWith((draft) => {
      (draft.accommodations[0] as { nightlyRateIdr: number }).nightlyRateIdr = Number.MAX_SAFE_INTEGER;
    });
    const result = rejected(evaluate({}, REFERENCE, config));
    expect(codesOf(result)).toContain('subtotal-unsafe');
    expect(ruleIdsOf(result)).toContain('BR-032');
    expect('itinerary' in result).toBe(false);
  });

  it('rejects a configuration where minimum stay exceeds maximum stay', () => {
    const config = configWith((draft) => {
      (draft.stayPolicy as { minNights: number }).minNights = 15;
    });
    const result = rejected(evaluate({}, REFERENCE, config));
    expect(codesOf(result)).toContain('configuration-invalid');
  });

  it('rejects an invalid advance-window configuration', () => {
    const config = configWith((draft) => {
      (draft.stayPolicy as { maxAdvanceMonths: number }).maxAdvanceMonths = 0;
    });
    const result = rejected(evaluate({}, REFERENCE, config));
    expect(codesOf(result)).toContain('configuration-invalid');
  });

  it('rejects an invalid reference date', () => {
    const result = rejected(evaluate({}, { year: 2026, month: 2, day: 30 }));
    expect(codesOf(result)).toContain('reference-date-invalid');
  });
});

describe('§12.7 — visitor locale independence', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Intl, 'NumberFormat');
  afterEach(() => {
    if (descriptor) Object.defineProperty(Intl, 'NumberFormat', descriptor);
  });

  const locales = [
    { locale: 'id-ID', native: 'Rp2.400.000' },
    { locale: 'en-US', native: 'IDR 2,400,000.00' },
    { locale: 'de-DE', native: '2.400.000' },
  ];

  for (const { locale, native } of locales) {
    it(`remains IDR 2,400,000 for a visitor whose locale is ${locale}`, () => {
      Object.defineProperty(Intl, 'NumberFormat', {
        value: function LocaleNumberFormat(): { format: () => string } {
          return { format: () => native };
        },
        configurable: true,
        writable: true,
      });
      const itinerary = accepted(evaluate());
      expect(itinerary.formattedNightlyRate).toBe('IDR 2,400,000');
      expect(itinerary.formattedSubtotal).toBe('IDR 4,800,000');
    });
  }
});

describe('§12.7 — property timezone versus visitor timezone', () => {
  it('validates the property date rather than the visitor local date', () => {
    // 02:00 UTC on 5 December is 10:00 in Makassar and still 4 December in Los Angeles.
    const instant = new Date('2026-12-05T02:00:00Z');
    const propertyDate = getPropertyDate(instant, SEREIN_CONFIG.stayPolicy.timezone)!;
    const visitorDate = getPropertyDate(instant, 'America/Los_Angeles')!;

    expect(propertyDate).toEqual({ year: 2026, month: 12, day: 5 });
    expect(visitorDate).toEqual({ year: 2026, month: 12, day: 4 });

    const atPropertyToday = evaluate({ checkIn: '2026-12-05', checkOut: '2026-12-07' }, propertyDate);
    expect(atPropertyToday.ok).toBe(true);

    // The same check-in would look like tomorrow to the visitor, but the
    // property-date evaluation above is the authoritative one.
    expect(visitorDate.day).toBe(4);
  });
});

describe('§12.8 — reference-date boundary examples', () => {
  it('uses 5 December 2026 as the earliest check-in', () => {
    expect(accepted(evaluate({ checkIn: '2026-12-05', checkOut: '2026-12-07' })).checkInIso).toBe('2026-12-05');
    expect(codesOf(rejected(evaluate({ checkIn: '2026-12-04', checkOut: '2026-12-06' })))).toContain(
      'check-in-in-past',
    );
  });

  it('uses 5 December 2027 as the latest check-in', () => {
    expect(accepted(evaluate({ checkIn: '2027-12-05', checkOut: '2027-12-07' })).checkInIso).toBe('2027-12-05');
  });

  it('allows 19 December 2027 as the latest check-out for a 5 December 2027 check-in', () => {
    const latest = accepted(evaluate({ checkIn: '2027-12-05', checkOut: '2027-12-19' }));
    expect(latest.nights).toBe(14);
    const tooLate = rejected(evaluate({ checkIn: '2027-12-05', checkOut: '2027-12-20' }));
    expect(codesOf(tooLate)).toContain('stay-too-long');
  });

  it('rejects a check-in on 6 December 2027', () => {
    expect(codesOf(rejected(evaluate({ checkIn: '2027-12-06', checkOut: '2027-12-08' })))).toContain(
      'check-in-beyond-window',
    );
  });

  it('clamps 29 February 2028 + 12 months to 28 February 2029', () => {
    const reference = { year: 2028, month: 2, day: 29 };
    expect(addCalendarMonthsClamped(reference, 12)).toEqual({ year: 2029, month: 2, day: 28 });

    const acceptedBoundary = evaluate({ checkIn: '2029-02-28', checkOut: '2029-03-02' }, reference);
    expect(accepted(acceptedBoundary).checkInIso).toBe('2029-02-28');

    const rejectedBeyond = evaluate({ checkIn: '2029-03-01', checkOut: '2029-03-03' }, reference);
    expect(codesOf(rejectedBeyond)).toContain('check-in-beyond-window');
  });

  it('clamps a 31 January reference to 28/29 February when adding one month', () => {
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
  });
});

describe('round-trip: itinerary dates are stable civil dates', () => {
  it('preserves the selected dates without timezone drift', () => {
    const itinerary = accepted(evaluate({ checkIn: '2026-12-31', checkOut: '2027-01-02' }));
    expect(parseIsoDate(itinerary.checkInIso)).toEqual(itinerary.checkIn);
    expect(parseIsoDate(itinerary.checkOutIso)).toEqual(itinerary.checkOut);
    expect(itinerary.checkInLabel).toBe('31 December 2026');
    expect(itinerary.checkOutLabel).toBe('2 January 2027');
  });
});
