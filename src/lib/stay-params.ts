/**
 * Untrusted URL state for the stay planner.
 *
 * PRD references: §11.4, §14.6 ("Treat URL parameters and externally supplied
 * state as untrusted input"), BR-005, BR-033, BR-037, FR-017.
 *
 * The inquiry route may receive `?stay=<id>`. Unknown values are surfaced as
 * rejected rather than silently coerced to a default accommodation.
 */

import type { AccommodationId, SereinConfig } from '../config/serein.config';
import { SEREIN_CONFIG, findAccommodation } from '../config/serein.config';

export interface AccommodationParamResolution {
  /** Valid accommodation id, or null when absent or not recognised. */
  readonly accommodationId: AccommodationId | null;
  /** True when a value was supplied but is not a configured category. */
  readonly rejected: boolean;
  /** The supplied value, preserved for diagnostics only. */
  readonly raw: string | null;
}

export function resolveAccommodationParam(
  value: string | null | undefined,
  config: SereinConfig = SEREIN_CONFIG,
): AccommodationParamResolution {
  if (value === null || value === undefined || value.trim().length === 0) {
    return { accommodationId: null, rejected: false, raw: null };
  }
  const raw = value.trim();
  const accommodation = findAccommodation(raw, config);
  if (!accommodation) return { accommodationId: null, rejected: true, raw };
  return { accommodationId: accommodation.id, rejected: false, raw };
}

/** Canonical inquiry link, used by accommodation pages and the header CTA. */
export function buildInquiryHref(accommodationId?: AccommodationId | null): string {
  if (!accommodationId) return '/inquire';
  return `/inquire?stay=${encodeURIComponent(accommodationId)}`;
}

/** Canonical accommodation detail link. */
export function buildStayHref(slug: string): string {
  return `/stay/${encodeURIComponent(slug)}`;
}
