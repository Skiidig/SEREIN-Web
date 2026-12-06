/**
 * Property-timezone date determination.
 *
 * PRD references: §12.1, §12.5, §15.2, BR-001, BR-012, BR-027, BR-036.
 *
 * The property's "today" is whatever calendar date it is in Asia/Makassar —
 * not the visitor's local date and not the UTC date. Determination goes
 * through `Intl.DateTimeFormat` with an explicit IANA zone, so a visitor in
 * another timezone cannot shift an eligibility decision (12.7: "User timezone
 * differs from property timezone").
 */

import type { CivilDate } from './calendar';

const formatterCache = new Map<string, Intl.DateTimeFormat>();

/** Validate an IANA timezone identifier without letting the runtime throw. */
export function isValidTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== 'string' || timeZone.length === 0) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

/**
 * The calendar date at `instant` in `timeZone`.
 * Returns `null` for an invalid instant or an unknown timezone.
 */
export function getPropertyDate(instant: Date, timeZone: string): CivilDate | null {
  if (!(instant instanceof Date) || Number.isNaN(instant.getTime())) return null;
  if (!isValidTimeZone(timeZone)) return null;

  let year = Number.NaN;
  let month = Number.NaN;
  let day = Number.NaN;

  for (const part of getFormatter(timeZone).formatToParts(instant)) {
    if (part.type === 'year') year = Number(part.value);
    else if (part.type === 'month') month = Number(part.value);
    else if (part.type === 'day') day = Number(part.value);
  }

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  return { year, month, day };
}

/**
 * A clock that always reports the current property date.
 * `now` is injectable so tests and audits can pin the reference instant
 * (12.5: "Remain independently testable using a controlled reference date").
 */
export function createPropertyClock(
  timeZone: string,
  now: () => Date = () => new Date(),
): () => CivilDate | null {
  return () => getPropertyDate(now(), timeZone);
}
