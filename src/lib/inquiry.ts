/**
 * Curated Stay Planner — pure inquiry evaluation.
 *
 * PRD references: §9.3, §11.4–§11.6, §12.2–§12.7, §15.2.
 *
 * Framework-independent by design: no DOM, no browser globals, no clock read.
 * The property "today" is injected as a reference date so every date-sensitive
 * branch is deterministic and independently testable (12.5, BR-036).
 *
 * A valid evaluation produces a *local demonstration itinerary* only. It never
 * represents availability, a reservation, a confirmation or a payable quote
 * (BR-008, BR-009, BR-023).
 */

import type {
  AccommodationConfig,
  AccommodationId,
  SereinConfig,
  StayPreferenceConfig,
} from '../config/serein.config';
import { SEREIN_CONFIG, findAccommodation, findPreference } from '../config/serein.config';
import type { BusinessRuleId } from './business-rules';
import type { CivilDate } from './calendar';
import {
  addCalendarMonthsClamped,
  compareCivilDates,
  differenceInCalendarNights,
  formatHumanDate,
  formatIsoDate,
  isValidCivilDate,
  parseIsoDate,
} from './calendar';
import { validateConfiguration } from './config-validation';
import { calculateSubtotalIdr, tryFormatIdr } from './currency';

export type InquiryField =
  | 'accommodation'
  | 'checkIn'
  | 'checkOut'
  | 'guests'
  | 'preferences'
  | 'configuration'
  | 'form';

export type InquiryIssueCode =
  | 'configuration-invalid'
  | 'reference-date-invalid'
  | 'accommodation-required'
  | 'accommodation-unknown'
  | 'guests-required'
  | 'guests-invalid'
  | 'guests-not-positive'
  | 'check-in-required'
  | 'check-in-malformed'
  | 'check-in-impossible'
  | 'check-out-required'
  | 'check-out-malformed'
  | 'check-out-impossible'
  | 'check-in-in-past'
  | 'check-out-not-after-check-in'
  | 'check-in-beyond-window'
  | 'advance-window-unavailable'
  | 'stay-too-short'
  | 'stay-too-long'
  | 'guests-exceed-capacity'
  | 'preference-unknown'
  | 'subtotal-unsafe';

export interface InquiryIssue {
  readonly ruleId: BusinessRuleId;
  readonly code: InquiryIssueCode;
  readonly field: InquiryField;
  /** Guest-facing message. Plain, specific, no booking implication (BR-007). */
  readonly message: string;
  /** Optional corrective guidance (BR-024 support). */
  readonly guidance?: string;
}

export interface RawInquiryInput {
  readonly accommodationId?: string | null;
  readonly checkIn?: string | null;
  readonly checkOut?: string | null;
  readonly guests?: string | number | null;
  readonly preferences?: readonly string[] | null;
}

export interface Itinerary {
  readonly accommodationId: AccommodationId;
  readonly accommodationName: string;
  readonly checkIn: CivilDate;
  readonly checkOut: CivilDate;
  readonly checkInIso: string;
  readonly checkOutIso: string;
  readonly checkInLabel: string;
  readonly checkOutLabel: string;
  readonly nights: number;
  readonly guests: number;
  readonly nightlyRateIdr: number;
  readonly formattedNightlyRate: string;
  readonly subtotalIdr: number;
  readonly formattedSubtotal: string;
  readonly units: 1;
  readonly preferences: readonly StayPreferenceConfig[];
  readonly referenceDate: CivilDate;
  readonly referenceDateIso: string;
  /** Explicit labelling required by BR-015. */
  readonly pricingLabel: string;
  /** BR-009: no availability was checked or guaranteed. */
  readonly availabilityGuaranteed: false;
  /** BR-023: this is not a booking. */
  readonly bookingConfirmed: false;
  /** BR-023: this is not a final payable quote. */
  readonly finalQuote: false;
  /** Canonical review signature used for stale-summary invalidation (BR-020). */
  readonly signature: string;
}

export type InquiryEvaluation =
  | { readonly ok: true; readonly itinerary: Itinerary }
  | {
      readonly ok: false;
      readonly issues: readonly InquiryIssue[];
      readonly suggestedAccommodationId: AccommodationId | null;
    };

export interface EvaluateInquiryOptions {
  /** The current calendar date in the property timezone. */
  readonly referenceDate: CivilDate;
  readonly config?: SereinConfig;
}

const ISO_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------------
// Input parsing
// ---------------------------------------------------------------------------

export type GuestParseResult =
  | { readonly ok: true; readonly guests: number }
  | {
      readonly ok: false;
      readonly code: 'guests-required' | 'guests-invalid' | 'guests-not-positive';
    };

/**
 * BR-003. Accepts the raw form value. Rejects fractions, signs, exponents and
 * unsafe magnitudes rather than truncating them into a plausible guest count.
 */
export function parseGuestCount(value: unknown): GuestParseResult {
  if (value === null || value === undefined || value === '') return { ok: false, code: 'guests-required' };
  let numeric: number;
  if (typeof value === 'number') {
    numeric = value;
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) return { ok: false, code: 'guests-required' };
    if (!/^\d+$/.test(trimmed)) return { ok: false, code: 'guests-invalid' };
    numeric = Number(trimmed);
  } else {
    return { ok: false, code: 'guests-invalid' };
  }
  if (!Number.isSafeInteger(numeric)) return { ok: false, code: 'guests-invalid' };
  if (numeric <= 0) return { ok: false, code: 'guests-not-positive' };
  return { ok: true, guests: numeric };
}

export interface DateInputResult {
  readonly status: 'missing' | 'malformed' | 'impossible' | 'valid';
  readonly date: CivilDate | null;
}

/** BR-037. Strict shape, then real-calendar existence — never rolled over. */
export function classifyDateInput(value: unknown): DateInputResult {
  if (value === null || value === undefined) return { status: 'missing', date: null };
  if (typeof value !== 'string') return { status: 'malformed', date: null };
  const trimmed = value.trim();
  if (trimmed.length === 0) return { status: 'missing', date: null };
  if (!ISO_SHAPE.test(trimmed)) return { status: 'malformed', date: null };
  const parsed = parseIsoDate(trimmed);
  if (!parsed) return { status: 'impossible', date: null };
  return { status: 'valid', date: parsed };
}

export type PreferenceResolution =
  | { readonly ok: true; readonly preferences: readonly StayPreferenceConfig[] }
  | { readonly ok: false };

/**
 * BR-016. Only predefined identifiers are accepted, duplicates are collapsed,
 * and the result is ordered by configuration so output is deterministic.
 * No free text can enter the itinerary.
 */
export function resolvePreferences(
  raw: readonly string[] | null | undefined,
  config: SereinConfig = SEREIN_CONFIG,
): PreferenceResolution {
  if (raw === null || raw === undefined) return { ok: true, preferences: [] };
  if (!Array.isArray(raw)) return { ok: false };
  const selected = new Set<string>();
  for (const entry of raw) {
    if (typeof entry !== 'string') return { ok: false };
    if (!findPreference(entry, config)) return { ok: false };
    selected.add(entry);
  }
  const ordered = config.preferences.filter((preference) => selected.has(preference.id));
  return { ok: true, preferences: ordered };
}

/**
 * BR-004 / BR-021: offer a larger configured accommodation, never a reduced
 * guest count. Returns the smallest category that can host the party.
 */
export function findCapacitySuggestion(
  guests: number,
  config: SereinConfig = SEREIN_CONFIG,
): AccommodationConfig | null {
  const candidates = config.accommodations
    .filter((accommodation) => accommodation.maxGuests >= guests)
    .sort((a, b) => a.maxGuests - b.maxGuests);
  return candidates[0] ?? null;
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

function makeIssue(
  ruleId: BusinessRuleId,
  code: InquiryIssueCode,
  field: InquiryField,
  message: string,
  guidance?: string,
): InquiryIssue {
  return guidance === undefined ? { ruleId, code, field, message } : { ruleId, code, field, message, guidance };
}

function buildSignature(
  referenceDate: CivilDate,
  accommodationId: AccommodationId,
  checkIn: string,
  checkOut: string,
  guests: number,
  preferenceIds: readonly string[],
): string {
  return [
    'serein-itinerary-v1',
    formatIsoDate(referenceDate),
    accommodationId,
    checkIn,
    checkOut,
    String(guests),
    [...preferenceIds].sort().join(','),
  ].join('|');
}

export function evaluateInquiry(
  raw: RawInquiryInput | null | undefined,
  options: EvaluateInquiryOptions,
): InquiryEvaluation {
  const config = options.config ?? SEREIN_CONFIG;
  const issues: InquiryIssue[] = [];
  let suggestedAccommodationId: AccommodationId | null = null;

  // BR-034: configuration is validated before any rule consumes it.
  const configuration = validateConfiguration(config);
  if (!configuration.ok) {
    return {
      ok: false,
      issues: [
        makeIssue(
          'BR-034',
          'configuration-invalid',
          'configuration',
          'The stay planner is unavailable because its configuration could not be validated, so no itinerary can be produced.',
        ),
      ],
      suggestedAccommodationId: null,
    };
  }

  const referenceDate = options.referenceDate;
  if (!isValidCivilDate(referenceDate)) {
    return {
      ok: false,
      issues: [
        makeIssue(
          'BR-036',
          'reference-date-invalid',
          'configuration',
          'The current property date could not be determined, so stay eligibility cannot be evaluated.',
        ),
      ],
      suggestedAccommodationId: null,
    };
  }

  const policy = config.stayPolicy;
  const input: RawInquiryInput = raw ?? {};

  // -- Accommodation (BR-005) ---------------------------------------------
  const accommodationIdInput = typeof input.accommodationId === 'string' ? input.accommodationId.trim() : '';
  const accommodation = findAccommodation(accommodationIdInput, config);
  if (accommodationIdInput.length === 0) {
    issues.push(makeIssue('BR-005', 'accommodation-required', 'accommodation', 'Choose an accommodation to continue.'));
  } else if (!accommodation) {
    issues.push(
      makeIssue(
        'BR-005',
        'accommodation-unknown',
        'accommodation',
        'That accommodation is not part of this demonstration.',
        `Available options: ${config.accommodations.map((entry) => entry.name).join(' and ')}.`,
      ),
    );
  }

  // -- Guests (BR-003) ----------------------------------------------------
  const guests = parseGuestCount(input.guests);
  if (!guests.ok) {
    switch (guests.code) {
      case 'guests-required':
        issues.push(makeIssue('BR-003', 'guests-required', 'guests', 'Enter the number of guests.'));
        break;
      case 'guests-invalid':
        issues.push(
          makeIssue('BR-003', 'guests-invalid', 'guests', 'Guest count must be a whole number, for example 2.'),
        );
        break;
      case 'guests-not-positive':
        issues.push(makeIssue('BR-003', 'guests-not-positive', 'guests', 'Guest count must be at least one.'));
        break;
    }
  }

  // -- Dates (BR-001, BR-002, BR-037) -------------------------------------
  const checkIn = classifyDateInput(input.checkIn);
  if (checkIn.status === 'missing') {
    issues.push(makeIssue('BR-001', 'check-in-required', 'checkIn', 'Choose a check-in date.'));
  } else if (checkIn.status === 'malformed') {
    issues.push(
      makeIssue(
        'BR-037',
        'check-in-malformed',
        'checkIn',
        'Check-in must be a valid calendar date written as YYYY-MM-DD.',
      ),
    );
  } else if (checkIn.status === 'impossible') {
    issues.push(
      makeIssue('BR-037', 'check-in-impossible', 'checkIn', 'That check-in date does not exist in the calendar.'),
    );
  }

  const checkOut = classifyDateInput(input.checkOut);
  if (checkOut.status === 'missing') {
    issues.push(makeIssue('BR-002', 'check-out-required', 'checkOut', 'Choose a check-out date.'));
  } else if (checkOut.status === 'malformed') {
    issues.push(
      makeIssue(
        'BR-037',
        'check-out-malformed',
        'checkOut',
        'Check-out must be a valid calendar date written as YYYY-MM-DD.',
      ),
    );
  } else if (checkOut.status === 'impossible') {
    issues.push(
      makeIssue('BR-037', 'check-out-impossible', 'checkOut', 'That check-out date does not exist in the calendar.'),
    );
  }

  // -- Check-in window (BR-001, BR-027, BR-028, BR-029, BR-030) -----------
  let maximumCheckIn: CivilDate | null = null;
  if (checkIn.status === 'valid' && checkIn.date) {
    if (compareCivilDates(checkIn.date, referenceDate) < 0) {
      issues.push(
        makeIssue(
          'BR-001',
          'check-in-in-past',
          'checkIn',
          `Check-in cannot be earlier than ${formatHumanDate(referenceDate)}, the current date at the property.`,
        ),
      );
    }
    maximumCheckIn = addCalendarMonthsClamped(referenceDate, policy.maxAdvanceMonths);
    if (!maximumCheckIn) {
      issues.push(
        makeIssue(
          'BR-028',
          'advance-window-unavailable',
          'checkIn',
          'The advance check-in window could not be calculated, so this date cannot be accepted.',
        ),
      );
    } else if (compareCivilDates(checkIn.date, maximumCheckIn) > 0) {
      issues.push(
        makeIssue(
          'BR-027',
          'check-in-beyond-window',
          'checkIn',
          `Check-in must be on or before ${formatHumanDate(maximumCheckIn)}, which is ${policy.maxAdvanceMonths} calendar months from the current property date.`,
        ),
      );
    }
  }

  // -- Duration (BR-002, BR-006, BR-013, BR-026, BR-030) ------------------
  let nights: number | null = null;
  if (checkIn.status === 'valid' && checkIn.date && checkOut.status === 'valid' && checkOut.date) {
    const difference = differenceInCalendarNights(checkIn.date, checkOut.date);
    if (difference <= 0) {
      issues.push(
        makeIssue('BR-002', 'check-out-not-after-check-in', 'checkOut', 'Check-out must be later than check-in.'),
      );
    } else {
      nights = difference;
      if (difference < policy.minNights) {
        issues.push(
          makeIssue(
            'BR-013',
            'stay-too-short',
            'checkOut',
            `This demonstration requires a minimum stay of ${policy.minNights} nights.`,
            `Your selection is ${difference} ${difference === 1 ? 'night' : 'nights'}.`,
          ),
        );
      } else if (difference > policy.maxNights) {
        issues.push(
          makeIssue(
            'BR-026',
            'stay-too-long',
            'checkOut',
            `The maximum stay for this demonstration is ${policy.maxNights} nights.`,
            `Your selection is ${difference} nights.`,
          ),
        );
      }
    }
  }

  // -- Capacity (BR-004, BR-021) ------------------------------------------
  if (accommodation && guests.ok && guests.guests > accommodation.maxGuests) {
    const suggestion = findCapacitySuggestion(guests.guests, config);
    if (suggestion && suggestion.id !== accommodation.id) suggestedAccommodationId = suggestion.id;
    issues.push(
      makeIssue(
        'BR-004',
        'guests-exceed-capacity',
        'guests',
        `${accommodation.name} accommodates up to ${accommodation.maxGuests} guests.`,
        suggestion
          ? `${suggestion.name} accommodates up to ${suggestion.maxGuests} guests.`
          : 'No single unit in this demonstration accommodates that many guests.',
      ),
    );
  }

  // -- Preferences (BR-016) -----------------------------------------------
  const preferences = resolvePreferences(input.preferences, config);
  if (!preferences.ok) {
    issues.push(
      makeIssue(
        'BR-016',
        'preference-unknown',
        'preferences',
        'One or more selected preferences are not part of the predefined list, so they were not applied.',
      ),
    );
  }

  if (issues.length > 0 || !accommodation || !guests.ok || nights === null || !preferences.ok) {
    return { ok: false, issues, suggestedAccommodationId };
  }

  // -- Pricing (BR-014, BR-032) -------------------------------------------
  const nightlyRate = tryFormatIdr(accommodation.nightlyRateIdr);
  const subtotal = calculateSubtotalIdr(accommodation.nightlyRateIdr, nights);
  if (!nightlyRate.ok || !subtotal.ok) {
    issues.push(
      makeIssue(
        'BR-032',
        'subtotal-unsafe',
        'form',
        'The illustrative subtotal could not be calculated safely, so no itinerary has been produced.',
      ),
    );
    return { ok: false, issues, suggestedAccommodationId };
  }

  // -- Accept (BR-008, BR-018, BR-023, BR-024) ----------------------------
  const checkInIso = formatIsoDate(checkIn.date as CivilDate);
  const checkOutIso = formatIsoDate(checkOut.date as CivilDate);

  const itinerary: Itinerary = {
    accommodationId: accommodation.id,
    accommodationName: accommodation.name,
    checkIn: checkIn.date as CivilDate,
    checkOut: checkOut.date as CivilDate,
    checkInIso,
    checkOutIso,
    checkInLabel: formatHumanDate(checkIn.date as CivilDate),
    checkOutLabel: formatHumanDate(checkOut.date as CivilDate),
    nights,
    guests: guests.guests,
    nightlyRateIdr: nightlyRate.amount,
    formattedNightlyRate: nightlyRate.formatted,
    subtotalIdr: subtotal.amount,
    formattedSubtotal: subtotal.formatted,
    units: 1,
    preferences: preferences.preferences,
    referenceDate,
    referenceDateIso: formatIsoDate(referenceDate),
    pricingLabel: 'Illustrative accommodation subtotal',
    availabilityGuaranteed: false,
    bookingConfirmed: false,
    finalQuote: false,
    signature: buildSignature(
      referenceDate,
      accommodation.id,
      checkInIso,
      checkOutIso,
      guests.guests,
      preferences.preferences.map((preference) => preference.id),
    ),
  };

  return { ok: true, itinerary };
}

// ---------------------------------------------------------------------------
// Summary lifecycle (BR-020, BR-025, BR-035, BR-036)
// ---------------------------------------------------------------------------

export interface SummaryReconciliation {
  readonly itinerary: Itinerary | null;
  /** True when a previously accepted summary was withdrawn or replaced. */
  readonly invalidated: boolean;
}

/**
 * Reconcile a previously reviewed itinerary against a fresh evaluation.
 * Any invalid result withdraws the summary, and any change in the review
 * signature replaces it — an accepted subtotal can never survive a change to
 * the input that produced it.
 */
export function reconcileSummary(
  previous: Itinerary | null,
  evaluation: InquiryEvaluation,
): SummaryReconciliation {
  if (!evaluation.ok) {
    return { itinerary: null, invalidated: previous !== null };
  }
  if (previous === null) return { itinerary: evaluation.itinerary, invalidated: false };
  if (previous.signature !== evaluation.itinerary.signature) {
    return { itinerary: evaluation.itinerary, invalidated: true };
  }
  return { itinerary: previous, invalidated: false };
}
