import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

import { addCivilDays, addCalendarMonthsClamped, formatIsoDate } from '../../src/lib/calendar';
import type { CivilDate } from '../../src/lib/calendar';
import { getPropertyDate } from '../../src/lib/property-time';

export const PROPERTY_TIMEZONE = 'Asia/Makassar';

export const ROUTES = ['/', '/suites', '/stay/garden-suite', '/stay/pool-residence', '/inquire'] as const;

export function propertyToday(): CivilDate {
  const today = getPropertyDate(new Date(), PROPERTY_TIMEZONE);
  if (!today) throw new Error('Unable to determine the current property date.');
  return today;
}

export function offset(date: CivilDate, days: number): CivilDate {
  const result = addCivilDays(date, days);
  if (!result) throw new Error('Date arithmetic left the supported range.');
  return result;
}

export function iso(date: CivilDate): string {
  return formatIsoDate(date);
}

export function advanceWindowBoundary(): CivilDate {
  const boundary = addCalendarMonthsClamped(propertyToday(), 12);
  if (!boundary) throw new Error('Unable to calculate the advance-window boundary.');
  return boundary;
}

export interface PlannerSelection {
  accommodation?: 'garden-suite' | 'pool-residence';
  checkIn?: string;
  checkOut?: string;
  guests?: string;
  preferences?: readonly string[];
}

export async function openPlanner(page: Page, query = ''): Promise<void> {
  await page.goto(`/inquire${query}`);
  await expect(page.locator('#planner-form')).toBeVisible();
}

export async function fillPlanner(page: Page, selection: PlannerSelection): Promise<void> {
  if (selection.accommodation) {
    await page.locator(`#accommodation-${selection.accommodation}`).check();
  }
  if (selection.checkIn !== undefined) {
    await page.locator('#check-in').fill(selection.checkIn);
  }
  if (selection.checkOut !== undefined) {
    await page.locator('#check-out').fill(selection.checkOut);
  }
  if (selection.guests !== undefined) {
    await page.locator('#guests').fill(selection.guests);
  }
  for (const preference of selection.preferences ?? []) {
    await page.locator(`#preference-${preference}`).check();
  }
}

export async function submitPlanner(page: Page): Promise<void> {
  await page.locator('#planner-submit').click();
}

export async function reviewStay(page: Page, selection: PlannerSelection): Promise<void> {
  await fillPlanner(page, selection);
  await submitPlanner(page);
}

/** Assert the document does not scroll horizontally at the current viewport. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));

  expect(
    metrics.scrollWidth,
    `document scrollWidth ${metrics.scrollWidth} exceeds clientWidth ${metrics.clientWidth}`,
  ).toBeLessThanOrEqual(metrics.clientWidth);
  expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
}
