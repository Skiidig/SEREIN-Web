import { expect, test } from '@playwright/test';

import { iso, offset, openPlanner, propertyToday } from './helpers';

const today = propertyToday();
const inDate = (days: number): string => iso(offset(today, days));

test.describe('keyboard operation', () => {
  test('the skip link moves focus into the main content', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');

    const skipLink = page.locator('.skip-link');
    await expect(skipLink).toBeFocused();
    await expect(skipLink).toBeVisible();

    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();
  });

  test('shows a visible focus indicator on keyboard focus', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');

    const outline = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement as Element);
      return { style: style.outlineStyle, width: style.outlineWidth };
    });
    expect(outline.style).not.toBe('none');
    expect(Number.parseFloat(outline.width)).toBeGreaterThan(0);
  });

  test('all primary navigation links are reachable by keyboard', async ({ page }) => {
    await page.goto('/');
    const nav = page.locator('nav[aria-label="Primary"]');

    for (const label of ['The Retreat', 'Suites', 'Experience', 'Plan your stay']) {
      await nav.getByRole('link', { name: label }).focus();
      await expect(nav.getByRole('link', { name: label })).toBeFocused();
    }
  });

  test.describe('mobile menu', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('opens with Enter, closes with Escape and restores focus', async ({ page }) => {
      await page.goto('/');
      const toggle = page.locator('.nav-toggle');
      const nav = page.locator('#primary-nav');

      await toggle.focus();
      await page.keyboard.press('Enter');
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(nav).toBeVisible();

      await page.keyboard.press('Escape');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(nav).toBeHidden();
      await expect(toggle).toBeFocused();
    });
  });

  test('the planner can be completed with the keyboard only', async ({ page }) => {
    await openPlanner(page);

    await page.locator('#accommodation-garden-suite').focus();
    await page.keyboard.press('Space');
    await expect(page.locator('#accommodation-garden-suite')).toBeChecked();

    await page.locator('#check-in').focus();
    await page.locator('#check-in').fill(inDate(5));
    await page.locator('#check-out').focus();
    await page.locator('#check-out').fill(inDate(7));
    await page.locator('#guests').focus();
    await page.locator('#guests').fill('2');

    await page.locator('#planner-submit').focus();
    await page.keyboard.press('Enter');

    await expect(page.locator('#itinerary-summary')).toBeVisible();
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 4,800,000');
  });

  test('radio group responds to arrow keys', async ({ page }) => {
    await openPlanner(page);
    await page.locator('#accommodation-garden-suite').check();
    await page.locator('#accommodation-garden-suite').focus();

    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#accommodation-pool-residence')).toBeChecked();
  });
});
