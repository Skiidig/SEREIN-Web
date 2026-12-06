import { expect, test } from '@playwright/test';

import { ROUTES } from './helpers';

/**
 * NFR-004 (no unnecessary continuous animation loops) and NFR-007 (no
 * unhandled runtime errors). Both are asserted on the production build.
 */
test.describe('runtime integrity', () => {
  for (const route of ROUTES) {
    test(`${route} raises no unhandled runtime errors`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));

      await page.goto(route);
      await page.waitForLoadState('networkidle');

      expect(errors, errors.join('\n')).toEqual([]);
    });

    test(`${route} runs no continuous animations`, async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState('networkidle');

      // Finite arrival animations (<= 740ms) must settle to zero running animations.
      await expect
        .poll(
          () =>
            page.evaluate(() =>
              document
                .getAnimations()
                .filter((a) => a.playState === 'running')
                .map((a) => a.constructor.name),
            ),
          { timeout: 2500 },
        )
        .toEqual([]);
    });
  }

  test('serves SVG favicon without 404 errors', async ({ page }) => {
    const response = await page.request.get('/favicon.svg');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');
  });
});
