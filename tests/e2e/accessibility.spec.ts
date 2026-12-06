import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { ROUTES, fillPlanner, iso, offset, openPlanner, propertyToday, submitPlanner } from './helpers';

const today = propertyToday();
const inDate = (days: number): string => iso(offset(today, days));

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function analyze(page: import('@playwright/test').Page) {
  return new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
}

test.describe('automated accessibility (axe-core, WCAG 2.2 A/AA + best practice)', () => {
  for (const route of ROUTES) {
    test(`${route} has no critical or serious violations`, async ({ page }) => {
      await page.goto(route);
      // Wait for finite arrival animations to settle so axe measures final
      // contrast rather than a mid-fade blended frame.
      await page.waitForFunction(
        () => document.getAnimations().filter((a) => a.playState === 'running').length === 0,
      );
      const results = await analyze(page);

      for (const violation of results.violations) {
        console.log(`[axe] ${route} ${violation.impact} ${violation.id}: ${violation.help}`);
      }

      const blocking = results.violations.filter(
        (violation) => violation.impact === 'critical' || violation.impact === 'serious',
      );
      expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
    });
  }

  test('/inquire has no critical or serious violations with a reviewed summary open', async ({ page }) => {
    await openPlanner(page);
    await fillPlanner(page, {
      accommodation: 'pool-residence',
      checkIn: inDate(5),
      checkOut: inDate(8),
      guests: '4',
    });
    await submitPlanner(page);
    await expect(page.locator('#itinerary-summary')).toBeVisible();

    const results = await analyze(page);
    const blocking = results.violations.filter(
      (violation) => violation.impact === 'critical' || violation.impact === 'serious',
    );
    expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });

  test('/inquire has no critical or serious violations with validation errors visible', async ({ page }) => {
    await openPlanner(page);
    await fillPlanner(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(6),
      guests: '3',
    });
    await submitPlanner(page);
    await expect(page.locator('#planner-errors')).toBeVisible();

    const results = await analyze(page);
    const blocking = results.violations.filter(
      (violation) => violation.impact === 'critical' || violation.impact === 'serious',
    );
    expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });
});

test.describe('mobile navigation overlay', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the full-screen menu has no violations while open', async ({ page }) => {
    await page.goto('/');
    await page.locator('.nav-toggle').click();
    await expect(page.locator('.nav-toggle')).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#primary-nav')).toBeVisible();
    // Analyse the settled overlay, not a mid-fade frame whose blended
    // colours would misreport contrast.
    await expect
      .poll(() => page.locator('.site-nav__note').evaluate((element) => getComputedStyle(element).opacity))
      .toBe('1');

    const results = await analyze(page);
    for (const violation of results.violations) {
      console.log(`[axe] menu-open ${violation.impact} ${violation.id}: ${violation.help}`);
    }

    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('the planner remains fully usable without motion', async ({ page }) => {
    await openPlanner(page);
    await fillPlanner(page, {
      accommodation: 'garden-suite',
      checkIn: inDate(5),
      checkOut: inDate(7),
      guests: '2',
    });
    await submitPlanner(page);

    await expect(page.locator('#itinerary-summary')).toBeVisible();
    await expect(page.locator('[data-summary="subtotal"]')).toHaveText('IDR 4,800,000');
  });
});

test.describe('keyboard focus on pending scroll reveals', () => {
  for (const route of ['/', '/suites'] as const) {
    test(`${route} reveals pending groups immediately when focused via Tab`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(route);
      await page.waitForLoadState('networkidle');

      for (let i = 0; i < 30; i++) {
        await page.keyboard.press('Tab');
        const opacity = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return 1;
          const revealGroup = el.closest('[data-reveal]');
          return Number.parseFloat(getComputedStyle(revealGroup || el).opacity);
        });
        expect(opacity).toBe(1);
      }
    });
  }
});
