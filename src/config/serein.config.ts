/**
 * SEREIN — centralized configuration.
 *
 * PRD references: §6.2, §6.3, §6.4, §12.1, §12.3, §12.5, §13.3, §15.2.
 *
 * This module is the single source of truth for:
 *  - brand identity (codename and provisional public naming),
 *  - accommodation inventory, capacity and illustrative nightly rates,
 *  - stay policy (timezone, minimum/maximum stay, advance check-in window),
 *  - currency presentation contract,
 *  - approved predefined non-personal stay preferences,
 *  - neutral imagery slot definitions (SER-IMG-001 … SER-IMG-009),
 *  - guest-facing disclosure copy.
 *
 * Nothing outside this file may hard-code a brand name, rate, capacity,
 * stay-policy bound, currency format, preference label or disclosure text.
 *
 * All values are demonstration assumptions recorded in the approved PRD
 * baseline (SER-PRD-001 v1.0). Configuration is validated at runtime before
 * use (BR-034) — see `src/lib/config-validation.ts`.
 */

/** Accommodation identifiers are stable, URL-safe slugs. */
export type AccommodationId = 'garden-suite' | 'pool-residence';

/** Neutral imagery slot identifiers. No final asset may be referenced before G1. */
export type ImageSlotId =
  | 'SER-IMG-001'
  | 'SER-IMG-002'
  | 'SER-IMG-003'
  | 'SER-IMG-004'
  | 'SER-IMG-005'
  | 'SER-IMG-006'
  | 'SER-IMG-007'
  | 'SER-IMG-008'
  | 'SER-IMG-009';

export interface BrandConfig {
  /** Internal project codename. Stable across renaming exercises. */
  readonly codename: string;
  /**
   * Public-facing display name. Provisional: OD-07 (final brand name and
   * tagline) remains open until the naming study and owner approval complete.
   */
  readonly displayName: string;
  /** Provisional tagline. OD-07 remains open. */
  readonly tagline: string;
  /** Studio credited with the concept. */
  readonly studio: string;
  /** Short label used in disclosure copy. */
  readonly conceptLabel: string;
  /** Location inspiration only — never a physical address claim (§6.3). */
  readonly locationInspiration: string;
  /** Primary website language (§6.1). */
  readonly language: string;
  /** Marks the naming state so the UI never presents it as final. */
  readonly namingStatus: 'provisional';
}

export interface AccommodationConfig {
  readonly id: AccommodationId;
  /** Path segment under /stay/. */
  readonly slug: string;
  readonly name: string;
  /** One-line positioning statement (§9.2). */
  readonly positioning: string;
  /** Short factual body copy. Fictional product-design assumptions (§6.3). */
  readonly description: string;
  /** Maximum guests per unit (§6.2, OD-20). */
  readonly maxGuests: number;
  /** Illustrative nightly rate in whole IDR (OD-21). */
  readonly nightlyRateIdr: number;
  /** Fictional inventory count. Narrative information, not availability (§6.2). */
  readonly units: number;
  /** Fictional room configuration. */
  readonly bedrooms: number;
  /** Fictional distinguishing characteristics (§9.2). */
  readonly amenities: readonly string[];
  /** Ordered imagery slots for this accommodation page. */
  readonly imageSlots: readonly ImageSlotId[];
  /** Copy provenance marker — never presented as verified property facts. */
  readonly contentStatus: 'fictional-assumption';
}

export interface StayPolicyConfig {
  /** IANA timezone used for every property-date determination (BR-012). */
  readonly timezone: string;
  /** Inclusive minimum nights (BR-013, BR-030). */
  readonly minNights: number;
  /** Inclusive maximum nights (BR-026, BR-030). */
  readonly maxNights: number;
  /** Calendar months of advance check-in allowed (BR-027, BR-028). */
  readonly maxAdvanceMonths: number;
  /** ISO 4217 code (BR-031). */
  readonly currency: 'IDR';
  /** Display locale for prose only — never used to format money (BR-031). */
  readonly displayLocale: 'en-GB';
  /** Fraction digits in the presentation contract (BR-031). */
  readonly fractionDigits: 0;
  /** One accommodation unit per itinerary (BR-024). */
  readonly unitsPerItinerary: 1;
}

export interface StayPreferenceConfig {
  readonly id: string;
  readonly label: string;
  /** Neutral, non-personal description. No free-text collection (BR-016). */
  readonly description: string;
}

export interface ImageSlotConfig {
  readonly id: ImageSlotId;
  /** Intended placement, used by the neutral placeholder and the asset manifest. */
  readonly placement: string;
  /** Neutral descriptive alternative text for the placeholder state. */
  readonly placeholderAlt: string;
  /** Aspect ratio string applied at the structural layer only. */
  readonly aspectRatio: string;
}

export interface DisclosureConfig {
  readonly concept: string;
  readonly illustrativePricing: string;
  readonly noReservation: string;
  readonly noAvailability: string;
  readonly taxesNotIncluded: string;
  readonly preferencesIllustrative: string;
  readonly noPersonalInformation: string;
  /** One-sentence pair for the footer's closing row. */
  readonly footerSummary: string;
}

export interface SereinConfig {
  readonly brand: BrandConfig;
  readonly accommodations: readonly AccommodationConfig[];
  readonly stayPolicy: StayPolicyConfig;
  readonly preferences: readonly StayPreferenceConfig[];
  readonly imageSlots: readonly ImageSlotConfig[];
  readonly disclosures: DisclosureConfig;
}

/** Approved non-personal preference identifiers (OD-22, §12.3). */
export const APPROVED_PREFERENCE_IDS = [
  'airport-transfer',
  'late-arrival',
  'breakfast-preference',
  'wellness-experience',
] as const;

export const SEREIN_CONFIG: SereinConfig = Object.freeze({
  brand: Object.freeze({
    codename: 'SEREIN',
    displayName: 'SEREIN',
    tagline: 'A quieter way to stay.',
    studio: 'ASTAWORKS',
    conceptLabel: 'Commercial Concept 001',
    locationInspiration: 'Ubud region, Bali, Indonesia',
    language: 'en',
    namingStatus: 'provisional',
  }),

  accommodations: Object.freeze([
    Object.freeze({
      id: 'garden-suite',
      slug: 'garden-suite',
      name: 'Garden Suite',
      positioning: 'A one-bedroom suite for two, held within the garden.',
      description:
        'The suite is imagined rather than surveyed: its size, facilities and outlook are illustrative.',
      maxGuests: 2,
      nightlyRateIdr: 2_400_000,
      units: 5,
      bedrooms: 1,
      amenities: Object.freeze([
        'One bedroom',
        'Private garden orientation',
        'Outdoor seating area',
        'Air conditioning',
        'Drinking water provided',
      ]),
      imageSlots: Object.freeze(['SER-IMG-003', 'SER-IMG-004'] as const),
      contentStatus: 'fictional-assumption',
    }),
    Object.freeze({
      id: 'pool-residence',
      slug: 'pool-residence',
      name: 'Pool Residence',
      positioning: 'A two-bedroom residence for up to four, opening to a private pool.',
      description:
        'The residence is imagined rather than surveyed: its size, facilities and outlook are illustrative.',
      maxGuests: 4,
      nightlyRateIdr: 4_200_000,
      units: 3,
      bedrooms: 2,
      amenities: Object.freeze([
        'Two bedrooms',
        'Private pool orientation',
        'Outdoor seating area',
        'Air conditioning',
        'Drinking water provided',
      ]),
      imageSlots: Object.freeze(['SER-IMG-005', 'SER-IMG-006'] as const),
      contentStatus: 'fictional-assumption',
    }),
  ]),

  stayPolicy: Object.freeze({
    timezone: 'Asia/Makassar',
    minNights: 2,
    maxNights: 14,
    maxAdvanceMonths: 12,
    currency: 'IDR',
    displayLocale: 'en-GB',
    fractionDigits: 0,
    unitsPerItinerary: 1,
  }),

  preferences: Object.freeze([
    Object.freeze({
      id: 'airport-transfer',
      label: 'Airport transfer',
      description: 'A note for arrival planning.',
    }),
    Object.freeze({
      id: 'late-arrival',
      label: 'Late arrival',
      description: 'Arriving after dark.',
    }),
    Object.freeze({
      id: 'breakfast-preference',
      label: 'Breakfast preference',
      description: 'A morning preference to note.',
    }),
    Object.freeze({
      id: 'wellness-experience',
      label: 'Wellness experience',
      description: 'A treatment or ritual to note.',
    }),
  ]),

  imageSlots: Object.freeze([
    Object.freeze({
      id: 'SER-IMG-001',
      placement: 'Homepage — full-bleed arrival hero',
      placeholderAlt: 'Morning light across a limestone pavilion reflected in a still pool.',
      aspectRatio: '16 / 9',
    }),
    Object.freeze({
      id: 'SER-IMG-002',
      placement: 'Homepage — The Retreat introduction',
      placeholderAlt: 'A stone threshold framed by timber screens and a reflecting pool.',
      aspectRatio: '4 / 5',
    }),
    Object.freeze({
      id: 'SER-IMG-003',
      placement: 'Garden Suite — primary image; homepage accommodation',
      placeholderAlt: 'A garden suite bedroom opening onto a private courtyard pool.',
      aspectRatio: '4 / 3',
    }),
    Object.freeze({
      id: 'SER-IMG-004',
      placement: 'Garden Suite — secondary image; Material & Atmosphere',
      placeholderAlt: 'A suite interior with a timber doorway, stone vanity and folded linen.',
      aspectRatio: '4 / 5',
    }),
    Object.freeze({
      id: 'SER-IMG-005',
      placement: 'Pool Residence — primary image; homepage accommodation',
      placeholderAlt: 'A pool residence with a green stone pool and open pavilions.',
      aspectRatio: '16 / 9',
    }),
    Object.freeze({
      id: 'SER-IMG-006',
      placement: 'Pool Residence — interior image',
      placeholderAlt: 'An open living pavilion with a linen sofa, teak table and pool beyond.',
      aspectRatio: '4 / 3',
    }),
    Object.freeze({
      id: 'SER-IMG-007',
      placement: 'Homepage — Beyond the Retreat',
      placeholderAlt: 'Morning mist and golden sunlight over terraced rice fields and tropical palms.',
      aspectRatio: '16 / 9',
    }),
    Object.freeze({
      id: 'SER-IMG-008',
      placement: 'Homepage — Daily Ritual',
      placeholderAlt: 'A ceramic cup of coffee on a teak table with the shadow of a hand.',
      aspectRatio: '4 / 5',
    }),
    Object.freeze({
      id: 'SER-IMG-009',
      placement: 'Homepage — Material & Light',
      placeholderAlt: 'The shadow of a tree across a pale wall.',
      aspectRatio: '4 / 5',
    }),
  ]),

  disclosures: Object.freeze({
    concept:
      'SEREIN is a fictional property concept by ASTAWORKS, not an operating accommodation business.',
    illustrativePricing:
      'Rates and subtotals are illustrative, not real accommodation rates, offers or quotes.',
    noReservation:
      'No reservation has been made.',
    noAvailability: 'Availability is not checked.',
    taxesNotIncluded:
      'Taxes, service charges and optional services are not calculated and are not included in the illustrative subtotal.',
    preferencesIllustrative:
      'Preferences are illustrative only. They do not arrange or confirm a service.',
    noPersonalInformation: 'This demonstration collects no personal information.',
    footerSummary:
      'SEREIN is a fictional property concept by ASTAWORKS. No reservation has been made; rates are illustrative.',
  }),
});

/** Look up an accommodation by identifier. Untrusted input is expected. */
export function findAccommodation(
  id: string | null | undefined,
  config: SereinConfig = SEREIN_CONFIG,
): AccommodationConfig | null {
  if (typeof id !== 'string' || id.length === 0) return null;
  return config.accommodations.find((accommodation) => accommodation.id === id) ?? null;
}

/** Look up a preference by identifier. Untrusted input is expected. */
export function findPreference(
  id: string,
  config: SereinConfig = SEREIN_CONFIG,
): StayPreferenceConfig | null {
  return config.preferences.find((preference) => preference.id === id) ?? null;
}
