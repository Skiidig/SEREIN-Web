import { expect, test } from '@playwright/test';

import { ROUTES } from './helpers';

test.describe('editorial motion and progressive enhancement', () => {
  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    for (const route of ROUTES) {
      test(`${route} renders all reveal targets visible with zero running animations`, async ({
        page,
      }) => {
        await page.goto(route);
        await page.waitForLoadState('networkidle');

        const hiddenCount = await page
          .locator('[data-reveal]')
          .evaluateAll((nodes) =>
            nodes.filter((el) => Number.parseFloat(getComputedStyle(el).opacity) < 1).length,
          );
        expect(hiddenCount).toBe(0);

        const running = await page.evaluate(() => document.getAnimations().length);
        expect(running).toBe(0);
      });
    }
  });

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    for (const route of ['/', '/suites', '/stay/garden-suite'] as const) {
      test(`${route} keeps all reveal targets visible`, async ({ page }) => {
        await page.goto(route);

        const hiddenCount = await page
          .locator('[data-reveal]')
          .evaluateAll((nodes) =>
            nodes.filter((el) => Number.parseFloat(getComputedStyle(el).opacity) < 1).length,
          );
        expect(hiddenCount).toBe(0);
      });
    }
  });

  test('scroll reveals settle visible and stay visible on scroll back up', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/suites');
    await page.waitForLoadState('networkidle');

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect
      .poll(() =>
        page
          .locator('[data-reveal]')
          .evaluateAll((nodes) =>
            nodes.every((el) => Number.parseFloat(getComputedStyle(el).opacity) === 1),
          ),
      )
      .toBe(true);

    // Scrolling back up must not re-hide revealed sections.
    await page.evaluate(() => window.scrollTo(0, 0));
    const states = await page
      .locator('[data-reveal]')
      .evaluateAll((nodes) => nodes.map((el) => (el as HTMLElement).dataset.revealState));
    expect(states.every((state) => state === 'visible')).toBe(true);
  });

  test('rapid suite switching settles cleanly with zero lingering animations', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    const tabs = ['#tab-pool', '#tab-garden', '#tab-pool', '#tab-garden', '#tab-pool', '#tab-garden'];
    for (const selector of tabs) {
      await page.locator(selector).click();
    }

    await expect(page.locator('#tab-garden')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#panel-garden')).toBeVisible();
    await expect(page.locator('#panel-pool')).toBeHidden();

    await expect
      .poll(() => page.evaluate(() => document.getAnimations().length), { timeout: 1500 })
      .toBe(0);
  });
});
