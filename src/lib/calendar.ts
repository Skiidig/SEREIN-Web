/**
 * Pure proleptic-Gregorian civil-date arithmetic.
 *
 * PRD references: §12.5, §15.2, BR-006, BR-028, BR-030, BR-033, BR-037.
 *
 * Deliberately framework-independent and timezone-independent: no `Date`
 * object, no `Intl`, no locale input. Calendar dates are treated as civil
 * dates (year/month/day), so no host, browser or UTC offset can shift them
 * (BR-037: invalid dates are rejected, never silently normalized).
 */

export interface CivilDate {
  readonly year: number;
  readonly month: number; // 1–12
  readonly day: number; // 1–31
}

export const MIN_YEAR = 1;
export const MAX_YEAR = 9999;

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isLeapYear(year: number): boolean {
  if (!Number.isInteger(year)) return false;
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 1:
    case 3:
    case 5:
    case 7:
    case 8:
    case 10:
    case 12:
      return 31;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    case 2:
      return isLeapYear(year) ? 29 : 28;
    default:
      return 0;
  }
}

/** True only for a real calendar date inside the supported year range. */
export function isValidCivilDate(value: unknown): value is CivilDate {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<CivilDate>;
  const { year, month, day } = candidate;
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year === undefined || month === undefined || day === undefined) return false;
  if (year < MIN_YEAR || year > MAX_YEAR) return false;
  if (month < 1 || month > 12) return false;
  const maxDay = daysInMonth(year, month);
  return day >= 1 && day <= maxDay;
}

/** Construct a civil date, or `null` when the field values are not a real date. */
export function createCivilDate(year: number, month: number, day: number): CivilDate | null {
  const value = { year, month, day };
  return isValidCivilDate(value) ? value : null;
}

/**
 * Strict `YYYY-MM-DD` parse. Returns `null` for malformed input and for
 * impossible dates such as 2026-02-30 or 2027-02-29 — never rolls over
 * (BR-037).
 */
export function parseIsoDate(input: unknown): CivilDate | null {
  if (typeof input !== 'string') return null;
  const match = ISO_DATE_PATTERN.exec(input);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return createCivilDate(year, month, day);
}

/** Serialize to strictly zero-padded `YYYY-MM-DD`. */
export function formatIsoDate(date: CivilDate): string {
  const year = String(date.year).padStart(4, '0');
  const month = String(date.month).padStart(2, '0');
  const day = String(date.day).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * Deterministic human-readable date ("5 December 2026").
 * Month names are fixed constants rather than `Intl`, so guest-facing copy is
 * identical in every browser and operating-system locale.
 */
export function formatHumanDate(date: CivilDate): string {
  const monthName = MONTH_NAMES[date.month - 1] ?? String(date.month);
  return `${date.day} ${monthName} ${date.year}`;
}

/** Lexicographic order is chronological order for `YYYY-MM-DD`. */
export function compareCivilDates(a: CivilDate, b: CivilDate): -1 | 0 | 1 {
  if (a.year !== b.year) return a.year < b.year ? -1 : 1;
  if (a.month !== b.month) return a.month < b.month ? -1 : 1;
  if (a.day !== b.day) return a.day < b.day ? -1 : 1;
  return 0;
}

export function isSameCivilDate(a: CivilDate, b: CivilDate): boolean {
  return compareCivilDates(a, b) === 0;
}

/**
 * Days since 1970-01-01 for a civil date (Howard Hinnant's `days_from_civil`).
 * Pure integer arithmetic — no timezone, no daylight-saving rules.
 */
export function toEpochDay(date: CivilDate): number {
  const monthIndex = date.month;
  const adjustedYear = date.year - (monthIndex <= 2 ? 1 : 0);
  const era = Math.floor(adjustedYear / 400);
  const yearOfEra = adjustedYear - era * 400;
  const dayOfYear =
    Math.floor((153 * (monthIndex + (monthIndex > 2 ? -3 : 9)) + 2) / 5) + date.day - 1;
  const dayOfEra =
    yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

/** Inverse of {@link toEpochDay}. */
export function fromEpochDay(epochDay: number): CivilDate | null {
  if (!Number.isSafeInteger(epochDay)) return null;
  const shifted = epochDay + 719468;
  const era = Math.floor(shifted / 146097);
  const dayOfEra = shifted - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146096)) /
      365,
  );
  const year = yearOfEra + era * 400;
  const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthPrime = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * monthPrime + 2) / 5) + 1;
  const month = monthPrime + (monthPrime < 10 ? 3 : -9);
  const civilYear = year + (month <= 2 ? 1 : 0);
  return createCivilDate(civilYear, month, day);
}

/** Add whole days. Returns `null` when the result leaves the supported range. */
export function addCivilDays(date: CivilDate, days: number): CivilDate | null {
  if (!Number.isSafeInteger(days)) return null;
  return fromEpochDay(toEpochDay(date) + days);
}

/** Whole calendar nights between two dates (check-out minus check-in). */
export function differenceInCalendarNights(checkIn: CivilDate, checkOut: CivilDate): number {
  return toEpochDay(checkOut) - toEpochDay(checkIn);
}

/**
 * Add calendar months with month-end clamping (§12.5).
 *
 * The corresponding day is kept where it exists; otherwise the last valid day
 * of the destination month is used, so 31 January + 1 month = 28/29 February.
 * Twelve calendar months is therefore not a 365-day interval (BR-028).
 */
export function addCalendarMonthsClamped(date: CivilDate, months: number): CivilDate | null {
  if (!Number.isSafeInteger(months)) return null;
  const totalMonths = (date.year - 1) * 12 + (date.month - 1) + months;
  if (!Number.isSafeInteger(totalMonths) || totalMonths < 0) return null;
  const year = Math.floor(totalMonths / 12) + 1;
  const month = (totalMonths % 12) + 1;
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  const day = Math.min(date.day, daysInMonth(year, month));
  return { year, month, day };
}
