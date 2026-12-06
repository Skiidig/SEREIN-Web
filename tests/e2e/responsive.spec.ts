import { expect, test } from '@playwright/test';

import { ROUTES, expectNoHorizontalOverflow } from './helpers';

const VIEWPORTS = [
  { width: 320, height: 800, label: '320' },
  { width: 390, height: 844, label: '390' },
  { width: 768, height: 1024, label: '768' },
  { width: 1024, height: 768, label: '1024' },
  { width: 1440, height: 900, label: '1440' },
  { width: 1920, height: 1080, label: '1920' },
  { width: 3440, height: 1440, label: '3440' },
] as const;

test.describe('responsive layout — no horizontal overflow', () => {
  for (const viewport of VIEWPORTS) {
    for (const route of ROUTES) {
      test(`${route} at ${viewport.label}px`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(route);
        await expect(page.locator('main#main-content')).toBeVisible();
        await expectNoHorizontalOverflow(page);
      });
    }
  }

  test('the planner form has no horizontal overflow at every viewport', async ({ page }) => {
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto('/inquire?stay=pool-residence');
      await expect(page.locator('#planner-form')).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });
});

test.describe('text scaling — 200% root font', () => {
  test('the editorial header keeps its wordmark and navigation clear', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '32px';
    });

    await expect
      .poll(() =>
        page.evaluate(() => {
          const header = document.querySelector<HTMLElement>('.site-header')!;
          const wordmark = document.querySelector<HTMLElement>('.wordmark')!;
          const links = [...document.querySelectorAll<HTMLElement>('.site-nav a')];
          const headerBox = header.getBoundingClientRect();
          const wordBox = wordmark.getBoundingClientRect();
          const overlap = links.filter((link) => {
            const box = link.getBoundingClientRect();
            return !(
              box.right < wordBox.left ||
              box.left > wordBox.right ||
              box.bottom < wordBox.top ||
              box.top > wordBox.bottom
            );
          }).length;
          const spill = links.filter(
            (link) => link.getBoundingClientRect().bottom > headerBox.bottom + 1,
          ).length;
          return { overlap, spill, headerHeight: Math.round(headerBox.height) };
        }),
      )
      .toEqual({ overlap: 0, spill: 0, headerHeight: expect.any(Number) });

    const metrics = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(metrics.scroll).toBeLessThanOrEqual(metrics.client);

    await expect
      .poll(() =>
        page.evaluate(() => {
          const header = document.querySelector<HTMLElement>('.site-header')!;
          const actual = Number.parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue('--header-actual'),
          );
          return actual >= header.offsetHeight;
        }),
      )
      .toBe(true);
  });

  test('a detail page offsets its content by the measured header height', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/stay/garden-suite');
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '32px';
    });

    await expect
      .poll(() =>
        page.evaluate(() => {
          const header = document.querySelector<HTMLElement>('.site-header')!;
          const main = document.querySelector<HTMLElement>('main#main-content')!;
          const offset = Math.round(Number.parseFloat(getComputedStyle(main).paddingTop));
          return offset >= header.offsetHeight - 1;
        }),
      )
      .toBe(true);
  });
});

test.describe('responsive composition evidence', () => {
  const captures = [
    { route: '/', width: 390, height: 844, name: 'home-mobile-390' },
    { route: '/', width: 1440, height: 900, name: 'home-desktop-1440' },
    { route: '/', width: 3440, height: 1440, name: 'home-ultrawide-3440' },
    { route: '/inquire', width: 390, height: 844, name: 'inquire-mobile-390' },
    { route: '/inquire', width: 1440, height: 900, name: 'inquire-desktop-1440' },
    { route: '/inquire', width: 3440, height: 1440, name: 'inquire-ultrawide-3440' },
    { route: '/stay/pool-residence', width: 1440, height: 900, name: 'stay-desktop-1440' },
  ] as const;

  for (const capture of captures) {
    test(`captures ${capture.name}`, async ({ page }) => {
      await page.setViewportSize({ width: capture.width, height: capture.height });
      await page.goto(capture.route);
      await page.screenshot({
        path: `test-results/screenshots/${capture.name}.png`,
        fullPage: false,
      });

      // Editorial content must not stretch with the viewport on ultrawide.
      // SER-CS-001 §5 sets a 1600px maximum editorial width.
      if (capture.width === 3440) {
        const containerWidth = await page
          .locator('.wrap')
          .first()
          .evaluate((node) => node.getBoundingClientRect().width);
        expect(containerWidth).toBeLessThanOrEqual(1610);
      }
    });
  }
});
