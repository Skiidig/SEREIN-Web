import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { validateConfiguration } from '../../src/lib/config-validation';
import { APPROVED_PREFERENCE_IDS, SEREIN_CONFIG } from '../../src/config/serein.config';

describe('configuration — shipped baseline matches PRD §12.1', () => {
  it('passes its own validation (BR-034)', () => {
    const result = validateConfiguration(SEREIN_CONFIG);
    expect(result.issues).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('defines the approved stay policy', () => {
    expect(SEREIN_CONFIG.stayPolicy).toEqual({
      timezone: 'Asia/Makassar',
      minNights: 2,
      maxNights: 14,
      maxAdvanceMonths: 12,
      currency: 'IDR',
      displayLocale: 'en-GB',
      fractionDigits: 0,
      unitsPerItinerary: 1,
    });
  });

  it('defines the two approved accommodation categories', () => {
    expect(SEREIN_CONFIG.accommodations).toHaveLength(2);

    const garden = SEREIN_CONFIG.accommodations.find((entry) => entry.id === 'garden-suite');
    const pool = SEREIN_CONFIG.accommodations.find((entry) => entry.id === 'pool-residence');

    expect(garden?.name).toBe('Garden Suite');
    expect(garden?.maxGuests).toBe(2);
    expect(garden?.nightlyRateIdr).toBe(2_400_000);
    expect(garden?.bedrooms).toBe(1);

    expect(pool?.name).toBe('Pool Residence');
    expect(pool?.maxGuests).toBe(4);
    expect(pool?.nightlyRateIdr).toBe(4_200_000);
    expect(pool?.bedrooms).toBe(2);
  });

  it('derives the PRD §12.4 subtotal bounds from configuration', () => {
    const bounds = SEREIN_CONFIG.accommodations.map((accommodation) => ({
      id: accommodation.id,
      min: accommodation.nightlyRateIdr * SEREIN_CONFIG.stayPolicy.minNights,
      max: accommodation.nightlyRateIdr * SEREIN_CONFIG.stayPolicy.maxNights,
    }));
    expect(bounds).toEqual([
      { id: 'garden-suite', min: 4_800_000, max: 33_600_000 },
      { id: 'pool-residence', min: 8_400_000, max: 58_800_000 },
    ]);
  });

  it('defines exactly the approved predefined preferences', () => {
    expect(SEREIN_CONFIG.preferences.map((preference) => preference.id)).toEqual([
      ...APPROVED_PREFERENCE_IDS,
    ]);
    expect(SEREIN_CONFIG.preferences.map((preference) => preference.label)).toEqual([
      'Airport transfer',
      'Late arrival',
      'Breakfast preference',
      'Wellness experience',
    ]);
  });

  it('defines all nine neutral imagery slots', () => {
    expect(SEREIN_CONFIG.imageSlots.map((slot) => slot.id)).toEqual([
      'SER-IMG-001',
      'SER-IMG-002',
      'SER-IMG-003',
      'SER-IMG-004',
      'SER-IMG-005',
      'SER-IMG-006',
      'SER-IMG-007',
      'SER-IMG-008',
      'SER-IMG-009',
    ]);
  });

  it('keeps brand identity centralized and explicitly provisional', () => {
    expect(SEREIN_CONFIG.brand.codename).toBe('SEREIN');
    expect(SEREIN_CONFIG.brand.studio).toBe('ASTAWORKS');
    expect(SEREIN_CONFIG.brand.namingStatus).toBe('provisional');
    expect(SEREIN_CONFIG.brand.displayName.length).toBeGreaterThan(0);
  });

  it('freezes configuration at every level so runtime mutation cannot drift policy', () => {
    expect(Object.isFrozen(SEREIN_CONFIG)).toBe(true);
    expect(Object.isFrozen(SEREIN_CONFIG.stayPolicy)).toBe(true);
    expect(Object.isFrozen(SEREIN_CONFIG.accommodations)).toBe(true);
    expect(Object.isFrozen(SEREIN_CONFIG.accommodations[0])).toBe(true);
    expect(Object.isFrozen(SEREIN_CONFIG.disclosures)).toBe(true);
  });
});

describe('configuration — no duplicated business constants outside the config module', () => {
  const SRC = join(process.cwd(), 'src');
  const CONFIG_FILE = join(SRC, 'config', 'serein.config.ts');

  function walk(dir: string): string[] {
    const entries = readdirSync(dir);
    const files: string[] = [];
    for (const entry of entries) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) files.push(...walk(full));
      else if (/\.(ts|astro|mjs|js)$/.test(entry)) files.push(full);
    }
    return files;
  }

  it('declares illustrative rates only in the configuration module', () => {
    const offenders: string[] = [];
    for (const file of walk(SRC)) {
      if (file === CONFIG_FILE) continue;
      const source = readFileSync(file, 'utf8');
      if (/\b2_400_000\b|\b4_200_000\b|\b2400000\b|\b4200000\b/.test(source)) {
        offenders.push(file.replace(process.cwd(), ''));
      }
    }
    expect(offenders).toEqual([]);
  });
});
