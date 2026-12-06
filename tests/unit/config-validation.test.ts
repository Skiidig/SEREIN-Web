import { describe, expect, it } from 'vitest';

import { SEREIN_CONFIG } from '../../src/config/serein.config';
import {
  ConfigurationError,
  assertValidConfiguration,
  validateConfiguration,
} from '../../src/lib/config-validation';

/* Deliberately loose clone helper: these tests mutate configuration to prove
   that invalid configuration is rejected (BR-034). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function draft(): any {
  return structuredClone(SEREIN_CONFIG);
}

function codes(config: unknown): string[] {
  return validateConfiguration(config).issues.map((issue) => issue.code);
}

describe('configuration validation — stay policy (BR-034)', () => {
  it('rejects a minimum stay greater than the maximum stay', () => {
    const config = draft();
    config.stayPolicy.minNights = 15;
    const result = validateConfiguration(config);
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain('stay-policy-min-exceeds-max');
  });

  it('rejects invalid advance-window values', () => {
    for (const value of [0, -3, 2.5, '12', null, 1201]) {
      const config = draft();
      config.stayPolicy.maxAdvanceMonths = value;
      expect(codes(config), String(value)).toContain('stay-policy-advance-window');
    }
  });

  it('rejects an unknown timezone instead of falling back to the host zone', () => {
    const config = draft();
    config.stayPolicy.timezone = 'Mars/Olympus';
    expect(codes(config)).toContain('stay-policy-invalid');
  });

  it('rejects a non-IDR currency and non-zero fraction digits', () => {
    const currency = draft();
    currency.stayPolicy.currency = 'USD';
    expect(codes(currency)).toContain('stay-policy-invalid');

    const fractions = draft();
    fractions.stayPolicy.fractionDigits = 2;
    expect(codes(fractions)).toContain('stay-policy-invalid');
  });

  it('rejects multiple accommodation units per itinerary', () => {
    const config = draft();
    config.stayPolicy.unitsPerItinerary = 2;
    expect(codes(config)).toContain('stay-policy-invalid');
  });
});

describe('configuration validation — accommodation inventory', () => {
  it('rejects negative, fractional and zero nightly rates', () => {
    for (const value of [-1, 2_400_000.5, 0, '2400000', null]) {
      const config = draft();
      config.accommodations[0].nightlyRateIdr = value;
      expect(codes(config), String(value)).toContain('accommodation-invalid');
    }
  });

  it('rejects non-positive capacity and unsafe integers', () => {
    for (const value of [0, -2, 2.5, Number.MAX_SAFE_INTEGER + 2]) {
      const config = draft();
      config.accommodations[0].maxGuests = value;
      expect(codes(config), String(value)).toContain('accommodation-invalid');
    }
  });

  it('rejects duplicate accommodation identifiers and slugs', () => {
    const config = draft();
    config.accommodations[1].id = config.accommodations[0].id;
    config.accommodations[1].slug = config.accommodations[0].slug;
    const result = codes(config);
    expect(result).toContain('accommodation-duplicate-id');
    expect(result).toContain('accommodation-duplicate-slug');
  });

  it('rejects a single-category inventory', () => {
    const config = draft();
    config.accommodations = [config.accommodations[0]];
    expect(codes(config)).toContain('accommodation-invalid');
  });
});

describe('configuration validation — preferences and imagery', () => {
  it('rejects preferences outside the approved predefined list (BR-016)', () => {
    const config = draft();
    config.preferences.push({
      id: 'guest-notes',
      label: 'Guest notes',
      description: 'Free text',
    });
    expect(codes(config)).toContain('preference-not-approved');
  });

  it('rejects personal-looking preference copy (BR-010)', () => {
    const config = draft();
    config.preferences[0].description = 'Send details to guest@example.com';
    expect(codes(config)).toContain('preference-invalid');
  });

  it('rejects duplicate preference identifiers', () => {
    const config = draft();
    config.preferences[1].id = config.preferences[0].id;
    expect(codes(config)).toContain('preference-duplicate-id');
  });

  it('requires every SER-IMG slot and rejects unknown accommodation references', () => {
    const missing = draft();
    missing.imageSlots = missing.imageSlots.filter(
      (slot: { id: string }) => slot.id !== 'SER-IMG-009',
    );
    expect(codes(missing)).toContain('image-slot-missing');

    const unknownReference = draft();
    unknownReference.accommodations[0].imageSlots = ['SER-IMG-999'];
    expect(codes(unknownReference)).toContain('image-slot-missing');
  });

  it('rejects an invalid aspect ratio', () => {
    const config = draft();
    config.imageSlots[0].aspectRatio = '16:9';
    expect(codes(config)).toContain('image-slot-invalid');
  });
});

describe('configuration validation — shape and disclosures', () => {
  it('rejects non-object configuration', () => {
    expect(validateConfiguration(null)).toEqual({
      ok: false,
      issues: [expect.objectContaining({ code: 'config-not-object' })],
    });
  });

  it('requires all disclosure copy', () => {
    const config = draft();
    delete config.disclosures.taxesNotIncluded;
    expect(codes(config)).toContain('disclosure-missing');
  });

  it('throws a typed error from the throwing variant', () => {
    const config = draft();
    config.stayPolicy.minNights = 99;
    expect(() => assertValidConfiguration(config)).toThrow(ConfigurationError);
    try {
      assertValidConfiguration(config);
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigurationError);
      expect((error as ConfigurationError).issues.length).toBeGreaterThan(0);
    }
  });
});
