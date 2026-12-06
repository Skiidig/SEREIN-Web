/**
 * Deterministic IDR presentation and monetary safety.
 *
 * PRD references: §12.1, §12.4, §12.6, §15.2, BR-014, BR-031, BR-032.
 *
 * The contract is fixed: uppercase `IDR`, one space, comma-grouped integer,
 * no fraction digits, no rupiah symbol, no abbreviation, no locale lookup.
 * `Intl.NumberFormat` is deliberately NOT used: its output depends on the
 * visitor's runtime locale data, and §12.6 forbids locale-dependent
 * substitution. Grouping is therefore performed on decimal digits only.
 *
 * Raw configuration and calculation values stay numeric integers; formatting
 * happens here, at the presentation boundary.
 */

export type MonetaryFailureReason =
  | 'not-a-number'
  | 'not-finite'
  | 'negative'
  | 'fractional'
  | 'unsafe'
  | 'overflow';

export type MonetaryResult =
  | { readonly ok: true; readonly amount: number; readonly formatted: string }
  | { readonly ok: false; readonly reason: MonetaryFailureReason };

/** A whole, non-negative, safe integer number of rupiah. */
export function isValidIdrAmount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

export function describeMonetaryFailure(reason: MonetaryFailureReason): string {
  switch (reason) {
    case 'not-a-number':
      return 'The amount is not a number.';
    case 'not-finite':
      return 'The amount is not finite.';
    case 'negative':
      return 'The amount is negative.';
    case 'fractional':
      return 'The amount is not a whole number of rupiah.';
    case 'unsafe':
      return 'The amount is outside the safe integer range.';
    case 'overflow':
      return 'The calculated subtotal is outside the safe integer range.';
  }
}

function checkAmount(value: unknown): MonetaryFailureReason | null {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'not-a-number';
  if (!Number.isFinite(value)) return 'not-finite';
  if (value < 0) return 'negative';
  if (!Number.isInteger(value)) return 'fractional';
  if (!Number.isSafeInteger(value)) return 'unsafe';
  return null;
}

/** Comma-group decimal digits. Never consults a locale. */
function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Format a validated IDR integer. Returns a result rather than throwing. */
export function tryFormatIdr(amount: unknown): MonetaryResult {
  const failure = checkAmount(amount);
  if (failure) return { ok: false, reason: failure };
  const value = amount as number;
  return { ok: true, amount: value, formatted: `IDR ${groupThousands(String(value))}` };
}

/**
 * Format a trusted IDR integer.
 * Throws when the value breaks the monetary contract — callers are expected
 * to have validated first, and failing loudly is preferable to printing an
 * inconsistent amount (BR-031, NFR-008).
 */
export function formatIdr(amount: unknown): string {
  const result = tryFormatIdr(amount);
  if (!result.ok) {
    throw new RangeError(`Refusing to format an invalid IDR amount: ${result.reason}`);
  }
  return result.formatted;
}

/**
 * Illustrative accommodation subtotal: nightly rate × valid nights (BR-014).
 * Rejects non-finite, fractional, negative or unsafe operands and unsafe
 * products (BR-032).
 */
export function calculateSubtotalIdr(nightlyRateIdr: unknown, nights: unknown): MonetaryResult {
  const rateFailure = checkAmount(nightlyRateIdr);
  if (rateFailure) return { ok: false, reason: rateFailure };
  if (typeof nights !== 'number' || !Number.isSafeInteger(nights) || nights < 0) {
    return { ok: false, reason: 'not-a-number' };
  }
  const rate = nightlyRateIdr as number;
  if (nights === 0) return { ok: true, amount: 0, formatted: formatIdr(0) };
  if (rate > Math.floor(Number.MAX_SAFE_INTEGER / nights)) {
    return { ok: false, reason: 'overflow' };
  }
  const amount = rate * nights;
  if (!isValidIdrAmount(amount)) return { ok: false, reason: 'overflow' };
  return { ok: true, amount, formatted: formatIdr(amount) };
}
