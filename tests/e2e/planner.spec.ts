import { expect, test } from '@playwright/test';

import {
  advanceWindowBoundary,
  fillPlanner,
  iso,
  offset,
  openPlanner,
  propertyToday,
  reviewStay,
  submitPlanner,
} from './helpers';

const today = propertyToday();
const inDate = (days: number): string => iso(offset(today, days));

test.describe('curated stay planner — accepted stays', () => {
  test('reviews a valid Garden Suite stay with the correct illustrative subtotal', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '2',
    });

    const summary = page.locator('#itinerary-summary');
    await expect(summary).toBeVisible();
    await expect(summary).toContainText('Garden Suite');
    await expect(summary.getByRole('term').filter({ hasText: 'Nights' })).toBeVisible();
    await expect(page.locator('[data-summary="nights"]')).toHaveText('2');
    await expect(page.locator('[data-summary="guests"]')).toHaveText('2');
    await expect(page.locator('[data-summary="rate"]')).toContainText('IDR 2,400,000');
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 4,800,000');
    await expect(page.locator('.planner-summary__fine')).toContainText('No reservation is made');
    await expect(page.locator('#planner-status')).toHaveText(/not a reservation/i);
  });

  test('reviews a valid Pool Residence stay with the correct illustrative subtotal', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'pool-residence',
      checkIn: inDate(5),
      checkOut: inDate(8),
      guests: '4',
    });

    await expect(page.locator('[data-summary="accommodation"]')).toHaveText('Pool Residence');
    await expect(page.locator('[data-summary="nights"]')).toHaveText('3');
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 12,600,000');
  });

  test('accepts the inclusive minimum and maximum stay boundaries', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '2',
    });
    await expect(page.locator('[data-summary="nights"]')).toHaveText('2');

    await fillPlanner(page, { checkOut: inDate(19), guests: '2' });
    await submitPlanner(page);
    await expect(page.locator('[data-summary="nights"]')).toHaveText('14');
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 33,600,000');
  });

  test('moves focus to the summary heading after a successful review', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '2',
    });
    await expect(page.locator('#summary-heading')).toBeFocused();
  });
});

test.describe('curated stay planner — validation', () => {
  test('rejects unsupported occupancy and suggests the larger accommodation', async ({ page }) => {
    await openPlanner(page);
    await fillPlanner(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '3',
    });

    // Live validation surfaces the issue before submission.
    await expect(page.locator('#planner-errors')).toBeVisible();
    await expect(page.locator('#planner-errors')).toContainText('Garden Suite accommodates up to 2 guests');
    await expect(page.locator('#planner-errors')).toContainText('Pool Residence accommodates up to 4 guests');

    await submitPlanner(page);
    await expect(page.locator('#itinerary-summary')).toBeHidden();
    await expect(page.locator('#planner-errors-heading')).toBeFocused();
    await expect(page.locator('#planner-status')).toContainText(/no summary has been produced/i);
  });

  test('rejects a stay shorter than the minimum', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(6),
      guests: '2',
    });
    await expect(page.locator('#planner-errors')).toContainText('minimum stay of 2 nights');
    await expect(page.locator('#itinerary-summary')).toBeHidden();
  });

  test('rejects a stay longer than the maximum', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(20),
      guests: '2',
    });
    await expect(page.locator('#planner-errors')).toContainText('maximum stay for this demonstration is 14 nights');
    await expect(page.locator('#itinerary-summary')).toBeHidden();
  });

  test('rejects a check-out that is not later than check-in', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(5),
      guests: '2',
    });
    await expect(page.locator('#planner-errors')).toContainText('Check-out must be later than check-in');
  });

  test('rejects a check-in before the current property date', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: iso(offset(today, -1)),
      checkOut: inDate(1),
      guests: '2',
    });
    await expect(page.locator('#planner-errors')).toContainText('Check-in cannot be earlier than');
  });

  test('rejects a missing accommodation or guest count', async ({ page }) => {
    await openPlanner(page);
    await page.locator('#check-in').fill(inDate(5));
    await page.locator('#check-out').fill(inDate(7));
    await submitPlanner(page);

    await expect(page.locator('#planner-errors')).toContainText('Choose an accommodation');
    await expect(page.locator('#planner-errors')).toContainText('Enter the number of guests');
  });

  test('accepts the exact advance-window boundary and rejects one day beyond it', async ({ page }) => {
    const boundary = advanceWindowBoundary();

    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: iso(boundary),
      checkOut: iso(offset(boundary, 2)),
      guests: '2',
    });
    await expect(page.locator('#itinerary-summary')).toBeVisible();

    await fillPlanner(page, {
      checkIn: iso(offset(boundary, 1)),
      checkOut: iso(offset(boundary, 3)),
    });
    await submitPlanner(page);
    await expect(page.locator('#planner-errors')).toContainText('Check-in must be on or before');
    await expect(page.locator('#itinerary-summary')).toBeHidden();
  });

  test('accepts a check-out beyond the window when check-in is eligible', async ({ page }) => {
    const boundary = advanceWindowBoundary();
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: iso(boundary),
      checkOut: iso(offset(boundary, 14)),
      guests: '2',
    });

    await expect(page.locator('#itinerary-summary')).toBeVisible();
    await expect(page.locator('[data-summary="nights"]')).toHaveText('14');
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 33,600,000');
  });
});

test.describe('curated stay planner — summary lifecycle', () => {
  test('withdraws the reviewed summary as soon as an input changes', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '2',
    });

    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 4,800,000');

    await page.locator('#check-out').fill(inDate(6));

    await expect(page.locator('#itinerary-summary')).toBeHidden();
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('');
    await expect(page.locator('body')).not.toContainText('IDR 4,800,000');
    await expect(page.locator('#planner-errors')).toContainText('minimum stay of 2 nights');
  });

  test('recalculates the subtotal when the accommodation changes', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '2',
    });
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 4,800,000');

    await page.locator('#accommodation-pool-residence').check();
    await submitPlanner(page);

    await expect(page.locator('[data-summary="accommodation"]')).toHaveText('Pool Residence');
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 8,400,000');
    await expect(page.locator('[data-summary="rate"]')).toContainText('IDR 4,200,000');
  });

  test('keeps the accommodation subtotal unchanged when preferences change', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '2',
    });
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 4,800,000');
    await expect(page.locator('[data-summary="preferences"]')).toHaveText('None selected');

    await page.locator('#preference-airport-transfer').check();
    await submitPlanner(page);

    await expect(page.locator('[data-summary="preferences"]')).toHaveText('Airport transfer');
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 4,800,000');

    await page.locator('#preference-wellness-experience').check();
    await submitPlanner(page);
    await expect(page.locator('[data-summary="preferences"]')).toHaveText(
      'Airport transfer, Wellness experience',
    );
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 4,800,000');
  });
});

test.describe('curated stay planner — URL state', () => {
  test('preserves the accommodation supplied by the URL', async ({ page }) => {
    await openPlanner(page, '?stay=pool-residence');
    await expect(page.locator('#accommodation-pool-residence')).toBeChecked();
    await expect(page.locator('#accommodation-garden-suite')).not.toBeChecked();
    await expect(page.locator('#selected-rate')).toContainText('IDR 4,200,000');
  });

  test('records the selected accommodation in the URL', async ({ page }) => {
    await openPlanner(page);
    await page.locator('#accommodation-garden-suite').check();
    await expect.poll(() => page.url()).toContain('stay=garden-suite');

    await page.locator('#accommodation-pool-residence').check();
    await expect.poll(() => page.url()).toContain('stay=pool-residence');
  });

  test('recovers safely from an unsupported URL parameter', async ({ page }) => {
    await openPlanner(page, '?stay=penthouse-suite');

    await expect(page.locator('#planner-notice')).toBeVisible();
    await expect(page.locator('#planner-notice')).toContainText('not part of this demonstration');
    await expect(page.locator('#accommodation-garden-suite')).not.toBeChecked();
    await expect(page.locator('#accommodation-pool-residence')).not.toBeChecked();
    await expect(page.locator('#planner-notice')).not.toContainText('penthouse');
  });
});

test.describe('curated stay planner — disclosure and privacy boundaries', () => {
  test('collects no personal information', async ({ page }) => {
    await openPlanner(page);

    const personalFields = page.locator(
      'input[type="text"], input[type="email"], input[type="tel"], input[type="password"], textarea',
    );
    await expect(personalFields).toHaveCount(0);
  });

  test('states the non-reservation, tax and preference limitations', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '2',
    });

    const disclosures = page.locator('.disclosures');
    await expect(disclosures).toContainText('not real accommodation rates');
    await expect(disclosures).toContainText('No reservation has been made');
    await expect(disclosures).toContainText('collects no personal information');
    await expect(page.locator('#itinerary-summary')).toContainText(
      'Taxes, service charges and optional services are not calculated',
    );
  });
});
