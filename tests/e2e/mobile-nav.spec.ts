import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { expectNoHorizontalOverflow } from './helpers';

const MOBILE = { width: 390, height: 844 } as const;

async function openMenu(page: Page) {
  await page.goto('/');
  const toggle = page.locator('.nav-toggle');
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#primary-nav')).toBeVisible();
  // Wait for the sheet and its last staggered item to finish entering so
  // geometry and screenshots reflect the settled composition.
  await expect
    .poll(() => page.locator('.site-nav__note').evaluate((element) => getComputedStyle(element).opacity))
    .toBe('1');
  return toggle;
}

async function setScroll(page: Page, top: number): Promise<void> {
  await page.evaluate((y) => {
    const previous = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, y);
    document.documentElement.style.scrollBehavior = previous;
  }, top);
}

test.describe('full-screen mobile navigation', () => {
  test.use({ viewport: MOBILE });

  test('opens as a full-viewport editorial overlay', async ({ page }) => {
    const toggle = await openMenu(page);
    const nav = page.locator('#primary-nav');
    const viewport = page.viewportSize()!;
    const box = await nav.boundingBox();
    expect(box).not.toBeNull();

    // The sheet itself covers the viewport, safe areas included.
    expect(Math.abs(box!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(box!.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(box!.width - viewport.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(box!.height - viewport.height)).toBeLessThanOrEqual(1);

    // SER-VIS-003: the overlay uses the owner-approved Linen token (#F4F1EA,
    // rgb(244, 241, 234)) instead of the superseded canvas colour. The
    // behavioural contract — a solid, opaque sheet covering the viewport — is
    // unchanged.
    expect(
      await nav.evaluate((element) => getComputedStyle(element).backgroundColor),
    ).toBe('rgb(244, 241, 234)');

    await expect(toggle).toHaveAccessibleName('Close');
    await expectNoHorizontalOverflow(page);

    await page.screenshot({
      path: 'test-results/ser-vis-002/interaction/mobile-menu-open-390.png',
    });
  });

  test('communicates its state through the toggle', async ({ page }) => {
    await page.goto('/');
    const toggle = page.locator('.nav-toggle');
    const nav = page.locator('#primary-nav');

    await expect(toggle).toHaveAccessibleName('Menu');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();

    await toggle.click();
    await expect(toggle).toHaveAccessibleName('Close');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(nav).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAccessibleName('Menu');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();
  });

  test('moves focus into the overlay and traps Tab and Shift+Tab', async ({ page }) => {
    await openMenu(page);

    const nav = page.locator('#primary-nav');
    const firstLink = nav.getByRole('link', { name: 'The Retreat' });
    const lastLink = nav.getByRole('link', { name: 'Plan your stay' });
    const wordmark = page.locator('.wordmark');

    await expect(firstLink).toBeFocused();

    await lastLink.focus();
    await page.keyboard.press('Tab');
    await expect(wordmark).toBeFocused();

    await page.keyboard.press('Shift+Tab');
    await expect(lastLink).toBeFocused();

    const nextControls = [wordmark, page.getByRole('button', { name: 'Close' }), firstLink,
      nav.getByRole('link', { name: 'Suites' }), nav.getByRole('link', { name: 'Experience' }), lastLink];
    for (const control of nextControls) {
      await page.keyboard.press('Tab');
      await expect(control).toBeFocused();
    }
  });

  test('makes the background inert while open', async ({ page }) => {
    await openMenu(page);

    await expect
      .poll(() => page.evaluate(() => document.querySelector('main')?.inert ?? false))
      .toBe(true);
    await expect
      .poll(() => page.evaluate(() => document.querySelector('footer')?.inert ?? false))
      .toBe(true);

    for (let step = 0; step < 10; step += 1) {
      await page.keyboard.press('Tab');
      const focusedInBackground = await page.evaluate(
        () => document.activeElement?.closest('main, footer') !== null,
      );
      expect(focusedInBackground).toBe(false);
    }
  });

  test('Escape closes, restores focus and the exact scroll position', async ({ page }) => {
    await page.goto('/');
    await setScroll(page, 640);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(640);

    const toggle = page.locator('.nav-toggle');
    const nav = page.locator('#primary-nav');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    expect(await page.evaluate(() => document.body.style.position)).toBe('fixed');
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
    await expect(nav).toBeHidden();

    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(640);
    expect(await page.evaluate(() => document.body.style.position)).toBe('');
    expect(await page.evaluate(() => document.querySelector('main')?.inert ?? false)).toBe(false);
  });

  test('a same-page anchor closes the menu before jumping', async ({ page }) => {
    await openMenu(page);
    const nav = page.locator('#primary-nav');

    await nav.getByRole('link', { name: 'Experience' }).click();

    await expect(page).toHaveURL(/\/#experiences$/);
    await expect(page.locator('.nav-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.body.style.position)).toBe('');
  });

  test('a routed link closes the menu and navigates', async ({ page }) => {
    await openMenu(page);
    const nav = page.locator('#primary-nav');

    await nav.getByRole('link', { name: 'Suites' }).click();

    await expect(page).toHaveURL(/\/suites\/?$/);
    await expect(page.locator('.nav-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#primary-nav')).toBeHidden();
    await expect(page.locator('main#main-content')).not.toHaveAttribute('inert', '');
    expect(await page.evaluate(() => document.body.style.position)).toBe('');
  });

  test('resizing to desktop closes cleanly and leaves the page usable', async ({ page }) => {
    await openMenu(page);
    const toggle = page.locator('.nav-toggle');
    const nav = page.locator('#primary-nav');

    await page.setViewportSize({ width: 1440, height: 900 });

    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeHidden();
    await expect(nav).toBeVisible();

    await expect.poll(() => page.evaluate(() => document.body.style.position)).toBe('');
    await expect
      .poll(() => page.evaluate(() => document.querySelector('main')?.inert ?? false))
      .toBe(false);

    const focusClass = await page.evaluate(
      () => (document.activeElement as HTMLElement | null)?.className ?? '',
    );
    expect(focusClass).not.toContain('nav-toggle');

    await nav.getByRole('link', { name: 'Experience' }).click();
    await expect(page).toHaveURL(/\/#experiences$/);
    await expect(page.locator('main#main-content')).toBeVisible();
  });

  test('five rapid toggles end closed, unlocked and inert-free', async ({ page }) => {
    await page.goto('/');
    await setScroll(page, 480);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(480);

    const toggle = page.locator('.nav-toggle');
    const nav = page.locator('#primary-nav');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await page.evaluate(() => {
      const button = document.querySelector<HTMLButtonElement>('.nav-toggle');
      for (let step = 0; step < 5; step += 1) button?.click();
    });

    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();
    expect(await page.evaluate(() => document.body.style.position)).toBe('');
    expect(await page.evaluate(() => document.querySelector('main')?.inert ?? false)).toBe(false);
    expect(await page.evaluate(() => document.querySelector('footer')?.inert ?? false)).toBe(false);
    expect(
      await page.evaluate(() => document.querySelector('.site-header')?.classList.contains('is-menu-open')),
    ).toBe(false);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(480);
  });

  test('without JavaScript the navigation is visible and the toggle is not', async ({ browser }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: MOBILE,
    });
    const page = await context.newPage();
    await page.goto('/');

    await expect(page.locator('#primary-nav')).toBeVisible();
    await expect(page.locator('#primary-nav').getByRole('link', { name: 'Experience' })).toBeVisible();
    await expect(page.locator('.nav-toggle')).toBeHidden();

    await context.close();
  });

  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('the overlay still opens and closes', async ({ page }) => {
      const toggle = await openMenu(page);
      const nav = page.locator('#primary-nav');
      await expect(nav).toBeVisible();

      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(nav).toBeHidden();
    });
  });
});

test.describe('full-screen mobile navigation at 320px', () => {
  test.use({ viewport: { width: 320, height: 800 } });

  test('covers the narrow viewport without horizontal overflow', async ({ page }) => {
    await openMenu(page);
    const viewport = page.viewportSize()!;
    const box = await page.locator('#primary-nav').boundingBox();
    expect(box).not.toBeNull();
    expect(Math.abs(box!.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(box!.height - viewport.height)).toBeLessThanOrEqual(1);

    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: 'test-results/ser-vis-002/interaction/mobile-menu-open-320.png',
    });
  });
});
