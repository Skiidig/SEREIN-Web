/**
 * Configuration validation (BR-034, §12.7).
 *
 * Configuration drives capacity, rates, stay policy and currency presentation,
 * so an invalid configuration must be rejected before it can produce an
 * itinerary — never partially applied and never "repaired" silently.
 *
 * Accepts `unknown` because the same validator guards the client-side
 * configuration payload, which is untrusted input at that boundary.
 */

import { APPROVED_PREFERENCE_IDS } from '../config/serein.config';
import { isValidIdrAmount } from './currency';
import { isValidTimeZone } from './property-time';

export interface ConfigIssue {
  readonly code: string;
  readonly path: string;
  readonly message: string;
}

export interface ConfigValidationResult {
  readonly ok: boolean;
  readonly issues: readonly ConfigIssue[];
}

export class ConfigurationError extends Error {
  readonly issues: readonly ConfigIssue[];

  constructor(issues: readonly ConfigIssue[]) {
    super(`Invalid SEREIN configuration (${issues.length} issue(s)): ${issues[0]?.code ?? 'unknown'}`);
    this.name = 'ConfigurationError';
    this.issues = issues;
  }
}

/** Upper bound for the advance window; 1 month … 100 years. */
const MAX_ADVANCE_MONTHS = 1200;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ASPECT_RATIO_PATTERN = /^[1-9]\d* \/ [1-9]\d*$/;
const REQUIRED_IMAGE_SLOTS = [
  'SER-IMG-001',
  'SER-IMG-002',
  'SER-IMG-003',
  'SER-IMG-004',
  'SER-IMG-005',
  'SER-IMG-006',
  'SER-IMG-007',
  'SER-IMG-008',
  'SER-IMG-009',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every(isNonEmptyString);
}

/**
 * Reject obvious personal-data carriers in predefined preference copy
 * (BR-010, BR-016): no email-like or long-digit sequences.
 */
function looksPersonal(value: string): boolean {
  return value.includes('@') || /\d{6,}/.test(value);
}

export function validateConfiguration(config: unknown): ConfigValidationResult {
  const issues: ConfigIssue[] = [];
  const add = (code: string, path: string, message: string): void => {
    issues.push({ code, path, message });
  };

  if (!isRecord(config)) {
    return { ok: false, issues: [{ code: 'config-not-object', path: '', message: 'Configuration must be an object.' }] };
  }

  // ---- Brand -------------------------------------------------------------
  const brand = config.brand;
  if (!isRecord(brand)) {
    add('brand-invalid', 'brand', 'Brand configuration is missing.');
  } else {
    for (const key of ['codename', 'displayName', 'tagline', 'studio', 'conceptLabel', 'locationInspiration', 'language'] as const) {
      if (!isNonEmptyString(brand[key])) {
        add('brand-invalid', `brand.${key}`, `Brand field "${key}" must be a non-empty string.`);
      }
    }
  }

  // ---- Accommodations ----------------------------------------------------
  const accommodations = config.accommodations;
  const accommodationIds = new Set<string>();
  const accommodationSlugs = new Set<string>();
  if (!Array.isArray(accommodations) || accommodations.length === 0) {
    add('accommodation-invalid', 'accommodations', 'At least one accommodation category is required.');
  } else {
    if (accommodations.length < 2) {
      add(
        'accommodation-invalid',
        'accommodations',
        'The approved inventory defines two distinguishable accommodation categories.',
      );
    }
    accommodations.forEach((entry, index) => {
      const path = `accommodations[${index}]`;
      if (!isRecord(entry)) {
        add('accommodation-invalid', path, 'Accommodation entry must be an object.');
        return;
      }
      if (!isNonEmptyString(entry.id) || !SLUG_PATTERN.test(entry.id)) {
        add('accommodation-invalid', `${path}.id`, 'Accommodation id must be a lowercase slug.');
      } else if (accommodationIds.has(entry.id)) {
        add('accommodation-duplicate-id', `${path}.id`, `Duplicate accommodation id "${entry.id}".`);
      } else {
        accommodationIds.add(entry.id);
      }
      if (!isNonEmptyString(entry.slug) || !SLUG_PATTERN.test(entry.slug)) {
        add('accommodation-invalid', `${path}.slug`, 'Accommodation slug must be a lowercase slug.');
      } else if (accommodationSlugs.has(entry.slug)) {
        add('accommodation-duplicate-slug', `${path}.slug`, `Duplicate accommodation slug "${entry.slug}".`);
      } else {
        accommodationSlugs.add(entry.slug);
      }
      if (!isNonEmptyString(entry.name)) {
        add('accommodation-invalid', `${path}.name`, 'Accommodation name is required.');
      }
      if (!isNonEmptyString(entry.positioning)) {
        add('accommodation-invalid', `${path}.positioning`, 'Accommodation positioning is required.');
      }
      if (!isNonEmptyString(entry.description)) {
        add('accommodation-invalid', `${path}.description`, 'Accommodation description is required.');
      }
      if (!isPositiveInteger(entry.maxGuests)) {
        add('accommodation-invalid', `${path}.maxGuests`, 'Maximum guests must be a positive integer.');
      }
      if (!isValidIdrAmount(entry.nightlyRateIdr) || entry.nightlyRateIdr === 0) {
        add('accommodation-invalid', `${path}.nightlyRateIdr`, 'Nightly rate must be a positive safe integer IDR amount.');
      }
      if (!isPositiveInteger(entry.units)) {
        add('accommodation-invalid', `${path}.units`, 'Unit count must be a positive integer.');
      }
      if (!isPositiveInteger(entry.bedrooms)) {
        add('accommodation-invalid', `${path}.bedrooms`, 'Bedroom count must be a positive integer.');
      }
      if (!isStringArray(entry.amenities)) {
        add('accommodation-invalid', `${path}.amenities`, 'Amenities must be a non-empty list of labels.');
      }
      if (!isStringArray(entry.imageSlots)) {
        add('accommodation-invalid', `${path}.imageSlots`, 'Image slots must be a non-empty list of slot ids.');
      }
    });
  }

  // ---- Stay policy -------------------------------------------------------
  const policy = config.stayPolicy;
  if (!isRecord(policy)) {
    add('stay-policy-invalid', 'stayPolicy', 'Stay policy is missing.');
  } else {
    if (!isValidTimeZone(policy.timezone)) {
      add('stay-policy-invalid', 'stayPolicy.timezone', 'Property timezone must be a valid IANA identifier.');
    }
    if (!isPositiveInteger(policy.minNights)) {
      add('stay-policy-invalid', 'stayPolicy.minNights', 'Minimum stay must be a positive integer.');
    }
    if (!isPositiveInteger(policy.maxNights)) {
      add('stay-policy-invalid', 'stayPolicy.maxNights', 'Maximum stay must be a positive integer.');
    }
    if (isPositiveInteger(policy.minNights) && isPositiveInteger(policy.maxNights) && policy.minNights > policy.maxNights) {
      add('stay-policy-min-exceeds-max', 'stayPolicy', 'Minimum stay must not exceed maximum stay.');
    }
    if (
      !isPositiveInteger(policy.maxAdvanceMonths) ||
      policy.maxAdvanceMonths > MAX_ADVANCE_MONTHS
    ) {
      add(
        'stay-policy-advance-window',
        'stayPolicy.maxAdvanceMonths',
        `Advance check-in window must be a positive integer number of months (maximum ${MAX_ADVANCE_MONTHS}).`,
      );
    }
    if (policy.currency !== 'IDR') {
      add('stay-policy-invalid', 'stayPolicy.currency', 'Currency must be IDR for this baseline.');
    }
    if (policy.fractionDigits !== 0) {
      add('stay-policy-invalid', 'stayPolicy.fractionDigits', 'Fraction digits must be 0.');
    }
    if (policy.unitsPerItinerary !== 1) {
      add('stay-policy-invalid', 'stayPolicy.unitsPerItinerary', 'Exactly one unit per itinerary is supported.');
    }
  }

  // ---- Preferences -------------------------------------------------------
  const preferences = config.preferences;
  const preferenceIds = new Set<string>();
  if (!Array.isArray(preferences) || preferences.length === 0) {
    add('preference-invalid', 'preferences', 'At least one predefined stay preference is required.');
  } else {
    preferences.forEach((entry, index) => {
      const path = `preferences[${index}]`;
      if (!isRecord(entry)) {
        add('preference-invalid', path, 'Preference entry must be an object.');
        return;
      }
      if (!isNonEmptyString(entry.id)) {
        add('preference-invalid', `${path}.id`, 'Preference id is required.');
      } else if (!(APPROVED_PREFERENCE_IDS as readonly string[]).includes(entry.id)) {
        add('preference-not-approved', `${path}.id`, `Preference "${entry.id}" is not an approved predefined option.`);
      } else if (preferenceIds.has(entry.id)) {
        add('preference-duplicate-id', `${path}.id`, `Duplicate preference id "${entry.id}".`);
      } else {
        preferenceIds.add(entry.id);
      }
      if (!isNonEmptyString(entry.label) || looksPersonal(entry.label)) {
        add('preference-invalid', `${path}.label`, 'Preference label must be non-personal text.');
      }
      if (!isNonEmptyString(entry.description) || looksPersonal(entry.description)) {
        add('preference-invalid', `${path}.description`, 'Preference description must be non-personal text.');
      }
    });
  }

  // ---- Imagery slots -----------------------------------------------------
  const imageSlots = config.imageSlots;
  const slotIds = new Set<string>();
  if (!Array.isArray(imageSlots)) {
    add('image-slot-invalid', 'imageSlots', 'Imagery slots are missing.');
  } else {
    imageSlots.forEach((slot, index) => {
      const path = `imageSlots[${index}]`;
      if (!isRecord(slot)) {
        add('image-slot-invalid', path, 'Image slot must be an object.');
        return;
      }
      if (!isNonEmptyString(slot.id)) {
        add('image-slot-invalid', `${path}.id`, 'Image slot id is required.');
      } else if (slotIds.has(slot.id)) {
        add('image-slot-duplicate-id', `${path}.id`, `Duplicate image slot id "${slot.id}".`);
      } else {
        slotIds.add(slot.id);
      }
      if (!isNonEmptyString(slot.placement)) {
        add('image-slot-invalid', `${path}.placement`, 'Image slot placement is required.');
      }
      if (!isNonEmptyString(slot.placeholderAlt)) {
        add('image-slot-invalid', `${path}.placeholderAlt`, 'Image slot placeholder alternative text is required.');
      }
      if (typeof slot.aspectRatio !== 'string' || !ASPECT_RATIO_PATTERN.test(slot.aspectRatio)) {
        add('image-slot-invalid', `${path}.aspectRatio`, 'Aspect ratio must be expressed as "w / h".');
      }
    });
    for (const required of REQUIRED_IMAGE_SLOTS) {
      if (!slotIds.has(required)) {
        add('image-slot-missing', 'imageSlots', `Required imagery slot ${required} is missing.`);
      }
    }
    if (Array.isArray(accommodations)) {
      accommodations.forEach((entry, index) => {
        if (!isRecord(entry) || !Array.isArray(entry.imageSlots)) return;
        entry.imageSlots.forEach((slotId, slotIndex) => {
          if (typeof slotId !== 'string' || !slotIds.has(slotId)) {
            add(
              'image-slot-missing',
              `accommodations[${index}].imageSlots[${slotIndex}]`,
              `Accommodation references unknown image slot "${String(slotId)}".`,
            );
          }
        });
      });
    }
  }

  // ---- Disclosures -------------------------------------------------------
  const disclosures = config.disclosures;
  if (!isRecord(disclosures)) {
    add('disclosure-missing', 'disclosures', 'Disclosure copy is missing.');
  } else {
    for (const key of [
      'concept',
      'illustrativePricing',
      'noReservation',
      'noAvailability',
      'taxesNotIncluded',
      'preferencesIllustrative',
      'noPersonalInformation',
    ] as const) {
      if (!isNonEmptyString(disclosures[key])) {
        add('disclosure-missing', `disclosures.${key}`, `Disclosure "${key}" is required.`);
      }
    }
  }

  return { ok: issues.length === 0, issues };
}

/** Throwing variant for build-time and module-initialization use (BR-034). */
export function assertValidConfiguration(config: unknown): void {
  const result = validateConfiguration(config);
  if (!result.ok) throw new ConfigurationError(result.issues);
}
