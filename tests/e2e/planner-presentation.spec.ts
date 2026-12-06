import { expect, test } from '@playwright/test';

import {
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

const ACCOMMODATION = [
  { path: '/stay/garden-suite', id: 'garden-suite', alternative: 'Pool Residence', alternativePath: '/stay/pool-residence' },
  { path: '/stay/pool-residence', id: 'pool-residence', alternative: 'Garden Suite', alternativePath: '/stay/garden-suite' },
] as const;

test.describe('planner composition', () => {
  test('renders four steps, one submit control and no personal-information fields', async ({ page }) => {
    await openPlanner(page);

    for (const id of ['accommodation-group', 'dates-group', 'guests-group', 'preferences-group']) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
      await expect(page.locator(`#${id}`)).toBeVisible();
    }

    await expect(page.locator('form#planner-form')).toHaveCount(1);
    await expect(page.locator('button[type="submit"], input[type="submit"]')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Review stay summary' })).toHaveCount(1);
    await expect(page.locator('#planner-submit')).toHaveAttribute('form', 'planner-form');

    await expect(
      page.locator(
        'input[type="text"], input[type="email"], input[type="tel"], input[type="password"], textarea',
      ),
    ).toHaveCount(0);
  });

  test('shows a live estimate only while the selection is valid, then the reviewed summary', async ({
    page,
  }) => {
    await openPlanner(page);
    await fillPlanner(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '2',
    });

    const estimate = page.locator('#planner-estimate');
    await expect(estimate).toBeVisible();
    await expect(estimate).toContainText('Illustrative estimate');
    await expect(estimate.locator('[data-estimate="subtotal"]')).toHaveText('IDR 4,800,000');
    await expect(page.locator('#itinerary-summary')).toBeHidden();

    await submitPlanner(page);

    await expect(page.locator('#itinerary-summary')).toBeVisible();
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 4,800,000');
    await expect(estimate).toBeHidden();
  });

  test('hides the estimate and the reviewed summary for an invalid duration', async ({ page }) => {
    await openPlanner(page);
    await reviewStay(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '2',
    });
    await expect(page.locator('#itinerary-summary')).toBeVisible();

    await page.locator('#check-out').fill(inDate(6));

    await expect(page.locator('#itinerary-summary')).toBeHidden();
    await expect(page.locator('#planner-estimate')).toBeHidden();
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('');
    await expect(page.locator('[data-estimate="subtotal"]')).toHaveText('');
    await expect(page.locator('#planner-errors')).toContainText('minimum stay of 2 nights');
  });

  test('surfaces unsupported occupancy without lowering the guest count', async ({ page }) => {
    await openPlanner(page);
    await fillPlanner(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '3',
    });

    await expect(page.locator('#guests')).toHaveValue('3');
    await expect(page.locator('#planner-errors')).toContainText(
      'Garden Suite accommodates up to 2 guests',
    );
    await expect(page.locator('#planner-errors')).toContainText(
      'Pool Residence accommodates up to 4 guests',
    );
    await expect(page.locator('#planner-estimate')).toBeHidden();

    await submitPlanner(page);

    await expect(page.locator('#guests')).toHaveValue('3');
    await expect(page.locator('#itinerary-summary')).toBeHidden();
  });

  test('updates the room preview and the URL without reloading', async ({ page }) => {
    await openPlanner(page);
    await page.evaluate(() => {
      (window as unknown as { __plannerNoReload?: boolean }).__plannerNoReload = true;
    });

    const poolCard = page.locator('.suite-card').filter({ hasText: 'Pool Residence' });
    await poolCard.click();

    await expect(page.locator('#accommodation-pool-residence')).toBeChecked();
    await expect.poll(() => page.url()).toContain('stay=pool-residence');
    await expect(page.locator('#summary-room-title')).toHaveText('Pool Residence');
    await expect(page.locator('[data-planner-media="pool-residence"]')).toBeVisible();
    await expect(page.locator('[data-planner-media="pool-residence"] img')).toBeVisible();
    await expect(page.locator('[data-planner-media="garden-suite"]')).toBeHidden();
    expect(
      await page.evaluate(() => (window as unknown as { __plannerNoReload?: boolean }).__plannerNoReload),
    ).toBe(true);
  });

  test('supports choosing a suite with Space and submitting with Enter', async ({ page }) => {
    await openPlanner(page);

    await page.locator('#accommodation-garden-suite').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('#accommodation-garden-suite')).toBeChecked();

    await page.locator('#check-in').fill(inDate(5));
    await page.locator('#check-out').fill(inDate(7));
    await page.locator('#guests').fill('2');

    await page.locator('#planner-submit').focus();
    await page.keyboard.press('Enter');

    await expect(page.locator('#itinerary-summary')).toBeVisible();
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 4,800,000');
  });
});

test.describe('accommodation detail template', () => {
  for (const entry of ACCOMMODATION) {
    test(`${entry.path} keeps its structure, carry-over and disclosures`, async ({ page }) => {
      await page.goto(entry.path);

      await expect(page.locator('h1')).toHaveCount(1);
      await expect(page.locator('.stay-hero')).toBeVisible();
      await expect(page.locator('#room')).toBeVisible();
      await expect(page.locator('.stay-meta')).toBeVisible();

      await expect(page.locator('.stay-hero').getByRole('link', { name: 'Plan your stay' })).toHaveAttribute(
        'href',
        `/inquire?stay=${entry.id}`,
      );
      await expect(page.getByRole('link', { name: 'All suites' })).toHaveAttribute('href', '/suites');
      await expect(page.getByRole('link', { name: `Compare the ${entry.alternative}` })).toHaveAttribute(
        'href',
        entry.alternativePath,
      );
      await expect(page.locator('.stay-detail__disclosure')).toContainText(
        'Availability is not checked',
      );
    });
  }
});
