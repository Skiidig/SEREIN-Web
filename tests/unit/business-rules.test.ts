import { describe, expect, it } from 'vitest';

import { SEREIN_CONFIG } from '../../src/config/serein.config';
import type { SereinConfig } from '../../src/config/serein.config';
import { BUSINESS_RULES, BUSINESS_RULE_IDS } from '../../src/lib/business-rules';
import type { BusinessRuleId } from '../../src/lib/business-rules';
import type { CivilDate } from '../../src/lib/calendar';
import { addCalendarMonthsClamped } from '../../src/lib/calendar';
import { formatIdr, tryFormatIdr } from '../../src/lib/currency';
import { evaluateInquiry, reconcileSummary } from '../../src/lib/inquiry';
import type { InquiryEvaluation, RawInquiryInput } from '../../src/lib/inquiry';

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

function issueCodes(result: InquiryEvaluation): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.code);
}

function ruleIds(result: InquiryEvaluation): string[] {
  return result.ok ? [] : result.issues.map((issue) => issue.ruleId);
}

function withConfig(mutate: (config: SereinConfig) => void): SereinConfig {
  const clone = structuredClone(SEREIN_CONFIG) as SereinConfig;
  mutate(clone);
  return clone;
}

describe('business-rule register — completeness', () => {
  it('declares BR-001 through BR-037 exactly once and in order', () => {
    const expected = Array.from({ length: 37 }, (_, index) => `BR-${String(index + 1).padStart(3, '0')}`);
    expect(BUSINESS_RULE_IDS).toEqual(expected);
  });

  it('gives every rule a statement, a layer and an implementation reference', () => {
    for (const rule of BUSINESS_RULES) {
      expect(rule.statement.length, rule.id).toBeGreaterThan(10);
      expect(['engine', 'configuration', 'presentation'], rule.id).toContain(rule.layer);
      expect(rule.implementation.length, rule.id).toBeGreaterThan(0);
    }
  });

  it('splits enforcement across exactly the three expected layers', () => {
    const byLayer = (layer: string) => BUSINESS_RULES.filter((rule) => rule.layer === layer).map((rule) => rule.id);
    expect(byLayer('engine')).toHaveLength(27);
    expect(byLayer('configuration')).toEqual(['BR-012', 'BR-024', 'BR-034']);
    expect(byLayer('presentation')).toEqual([
      'BR-007',
      'BR-009',
      'BR-010',
      'BR-011',
      'BR-015',
      'BR-017',
      'BR-022',
    ]);
  });
});

/**
 * Every rule enforced in the engine is exercised here by executing real code:
 * either an input is evaluated and the expected rule id is emitted, or a valid
 * boundary is accepted. The set of covered ids must equal the set of
 * engine-layer ids — an unexercised engine rule fails this test.
 */
const ENGINE_COVERAGE: ReadonlyArray<{ ruleId: BusinessRuleId; label: string; check: () => void }> = [
  {
    ruleId: 'BR-001',
    label: 'check-in before the property date is rejected',
    check: () => {
      expect(ruleIds(evaluate({ checkIn: '2026-12-04', checkOut: '2026-12-06' }))).toContain('BR-001');
    },
  },
  {
    ruleId: 'BR-002',
    label: 'check-out must be later than check-in',
    check: () => {
      expect(ruleIds(evaluate({ checkIn: '2026-12-10', checkOut: '2026-12-10' }))).toContain('BR-002');
    },
  },
  {
    ruleId: 'BR-003',
    label: 'guest count must be a positive integer',
    check: () => {
      for (const guests of ['0', '-1', '2.5', 'x']) {
        expect(ruleIds(evaluate({ guests })), guests).toContain('BR-003');
      }
    },
  },
  {
    ruleId: 'BR-004',
    label: 'guest count must not exceed capacity',
    check: () => {
      expect(ruleIds(evaluate({ guests: '3' }))).toContain('BR-004');
    },
  },
  {
    ruleId: 'BR-005',
    label: 'accommodation must match configured inventory',
    check: () => {
      expect(ruleIds(evaluate({ accommodationId: 'penthouse' }))).toContain('BR-005');
    },
  },
  {
    ruleId: 'BR-006',
    label: 'duration is counted in calendar nights across a year boundary',
    check: () => {
      const result = evaluate({ checkIn: '2026-12-30', checkOut: '2027-01-03' });
      expect(result.ok && result.itinerary.nights).toBe(4);
    },
  },
  {
    ruleId: 'BR-008',
    label: 'a valid submission yields a local demonstration itinerary only',
    check: () => {
      const result = evaluate();
      expect(result.ok && result.itinerary.bookingConfirmed).toBe(false);
      expect(result.ok && result.itinerary.availabilityGuaranteed).toBe(false);
    },
  },
  {
    ruleId: 'BR-013',
    label: 'minimum stay is enforced',
    check: () => {
      expect(ruleIds(evaluate({ checkOut: '2026-12-11' }))).toContain('BR-013');
    },
  },
  {
    ruleId: 'BR-014',
    label: 'subtotal equals rate multiplied by nights',
    check: () => {
      const result = evaluate();
      expect(result.ok && result.itinerary.subtotalIdr).toBe(4_800_000);
      expect(result.ok && result.itinerary.formattedSubtotal).toBe('IDR 4,800,000');
    },
  },
  {
    ruleId: 'BR-016',
    label: 'only predefined preference values are accepted',
    check: () => {
      expect(ruleIds(evaluate({ preferences: ['anything-goes'] }))).toContain('BR-016');
    },
  },
  {
    ruleId: 'BR-018',
    label: 'preferences never change the accommodation estimate',
    check: () => {
      const without = evaluate({ preferences: [] });
      const withPreferences = evaluate({ preferences: ['late-arrival', 'wellness-experience'] });
      expect(without.ok && withPreferences.ok && without.itinerary.subtotalIdr === withPreferences.itinerary.subtotalIdr).toBe(
        true,
      );
    },
  },
  {
    ruleId: 'BR-019',
    label: 'accommodation change recalculates capacity and estimate',
    check: () => {
      const garden = evaluate();
      const pool = evaluate({ accommodationId: 'pool-residence' });
      expect(garden.ok && garden.itinerary.subtotalIdr).toBe(4_800_000);
      expect(pool.ok && pool.itinerary.subtotalIdr).toBe(8_400_000);
      expect(ruleIds(evaluate({ accommodationId: 'garden-suite', guests: '4' }))).toContain('BR-004');
    },
  },
  {
    ruleId: 'BR-020',
    label: 'changed reviewed input invalidates the previous summary',
    check: () => {
      const first = evaluate();
      const previous = first.ok ? first.itinerary : null;
      const reconciliation = reconcileSummary(previous, evaluate({ checkIn: '2026-12-11', checkOut: '2026-12-13' }));
      expect(reconciliation.invalidated).toBe(true);
    },
  },
  {
    ruleId: 'BR-021',
    label: 'unsupported occupancy is guided, never silently reduced',
    check: () => {
      const result = evaluate({ guests: '3' });
      expect(result.ok).toBe(false);
      expect(result.ok === false && result.suggestedAccommodationId).toBe('pool-residence');
    },
  },
  {
    ruleId: 'BR-023',
    label: 'the itinerary is not a confirmed booking or final quote',
    check: () => {
      const result = evaluate();
      expect(result.ok && result.itinerary.finalQuote).toBe(false);
      expect(result.ok && result.itinerary.bookingConfirmed).toBe(false);
    },
  },
  {
    ruleId: 'BR-025',
    label: 'invalid input never generates an itinerary',
    check: () => {
      const result = evaluate({ checkOut: '2026-12-11' });
      expect(result.ok).toBe(false);
      expect('itinerary' in result).toBe(false);
    },
  },
  {
    ruleId: 'BR-026',
    label: 'maximum stay is enforced',
    check: () => {
      expect(ruleIds(evaluate({ checkOut: '2026-12-25' }))).toContain('BR-026');
    },
  },
  {
    ruleId: 'BR-027',
    label: 'check-in must stay inside the advance window',
    check: () => {
      expect(ruleIds(evaluate({ checkIn: '2027-12-06', checkOut: '2027-12-08' }))).toContain('BR-027');
    },
  },
  {
    ruleId: 'BR-028',
    label: 'the window uses calendar months with month-end clamping',
    check: () => {
      expect(addCalendarMonthsClamped({ year: 2028, month: 2, day: 29 }, 12)).toEqual({
        year: 2029,
        month: 2,
        day: 28,
      });
      expect(addCalendarMonthsClamped({ year: 2026, month: 1, day: 31 }, 1)).toEqual({
        year: 2026,
        month: 2,
        day: 28,
      });
    },
  },
  {
    ruleId: 'BR-029',
    label: 'the window applies to check-in, not check-out',
    check: () => {
      const result = evaluate({ checkIn: '2027-12-05', checkOut: '2027-12-19' });
      expect(result.ok && result.itinerary.nights).toBe(14);
    },
  },
  {
    ruleId: 'BR-030',
    label: 'duration and window boundaries are inclusive',
    check: () => {
      expect(evaluate({ checkOut: '2026-12-12' }).ok).toBe(true); // 2 nights
      expect(evaluate({ checkOut: '2026-12-24' }).ok).toBe(true); // 14 nights
      expect(evaluate({ checkOut: '2026-12-11' }).ok).toBe(false); // 1 night
      expect(evaluate({ checkOut: '2026-12-25' }).ok).toBe(false); // 15 nights
      expect(evaluate({ checkIn: '2027-12-05', checkOut: '2027-12-07' }).ok).toBe(true); // boundary
      expect(evaluate({ checkIn: '2027-12-06', checkOut: '2027-12-08' }).ok).toBe(false); // +1 day
    },
  },
  {
    ruleId: 'BR-031',
    label: 'money is formatted by the centralized contract',
    check: () => {
      expect(formatIdr(2_400_000)).toBe('IDR 2,400,000');
      expect(tryFormatIdr('Rp2.400.000')).toEqual({ ok: false, reason: 'not-a-number' });
    },
  },
  {
    ruleId: 'BR-032',
    label: 'unsafe integer subtotals are rejected',
    check: () => {
      const config = withConfig((draft) => {
        (draft.accommodations[0] as { nightlyRateIdr: number }).nightlyRateIdr = Number.MAX_SAFE_INTEGER;
      });
      expect(ruleIds(evaluate({}, REFERENCE, config))).toContain('BR-032');
    },
  },
  {
    ruleId: 'BR-033',
    label: 'validation does not depend on presentation-layer constraints',
    check: () => {
      // A value no date picker would emit is still validated by the engine.
      expect(ruleIds(evaluate({ checkIn: '1999-01-01', checkOut: '1999-01-03' }))).toContain('BR-001');
      expect(issueCodes(evaluate({ checkIn: '1999-01-01', checkOut: '1999-01-03' }))).toContain('check-in-in-past');
    },
  },
  {
    ruleId: 'BR-035',
    label: 'an invalid selection withdraws any previous valid subtotal',
    check: () => {
      const first = evaluate();
      const previous = first.ok ? first.itinerary : null;
      const reconciliation = reconcileSummary(previous, evaluate({ checkOut: '2026-12-11' }));
      expect(reconciliation.itinerary).toBeNull();
      expect(reconciliation.invalidated).toBe(true);
    },
  },
  {
    ruleId: 'BR-036',
    label: 'eligibility is refreshed when the property date changes',
    check: () => {
      const input = { checkIn: '2026-12-05', checkOut: '2026-12-07' };
      const first = evaluate(input);
      const previous = first.ok ? first.itinerary : null;
      const later = evaluate(input, { year: 2026, month: 12, day: 6 });
      expect(later.ok).toBe(false);
      expect(reconcileSummary(previous, later).invalidated).toBe(true);
    },
  },
  {
    ruleId: 'BR-037',
    label: 'impossible dates are rejected rather than normalized',
    check: () => {
      expect(ruleIds(evaluate({ checkIn: '2026-02-30' }))).toContain('BR-037');
      expect(ruleIds(evaluate({ checkIn: '2026-2-5' }))).toContain('BR-037');
    },
  },
];

describe('business-rule register — engine coverage by execution', () => {
  it('covers every engine-layer rule with an executing scenario', () => {
    const engineRuleIds = BUSINESS_RULES.filter((rule) => rule.layer === 'engine').map((rule) => rule.id);
    const coveredIds = ENGINE_COVERAGE.map((entry) => entry.ruleId);
    expect([...new Set(coveredIds)].sort()).toEqual([...engineRuleIds].sort());
    expect(coveredIds).toHaveLength(new Set(coveredIds).size);
  });

  for (const entry of ENGINE_COVERAGE) {
    it(`${entry.ruleId} — ${entry.label}`, () => {
      entry.check();
    });
  }
});
