import { expect, test } from '@playwright/test';

import { expectNoHorizontalOverflow } from './helpers';

const GARDEN_TAB = '#tab-garden';
const POOL_TAB = '#tab-pool';
const GARDEN_PANEL = '#panel-garden';
const POOL_PANEL = '#panel-pool';

test.describe('homepage suite switcher', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('exposes connected tabs and only the selected panel', async ({ page }) => {
    await page.goto('/');

    const gardenTab = page.locator(GARDEN_TAB);
    const poolTab = page.locator(POOL_TAB);
    const gardenPanel = page.locator(GARDEN_PANEL);
    const poolPanel = page.locator(POOL_PANEL);

    await expect(page.getByRole('tablist', { name: 'Suites' })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(2);

    await expect(gardenTab).toHaveAttribute('role', 'tab');
    await expect(gardenTab).toHaveAttribute('aria-controls', 'panel-garden');
    await expect(gardenTab).toHaveAttribute('aria-selected', 'true');
    await expect(gardenTab).toHaveAttribute('tabindex', '0');

    await expect(poolTab).toHaveAttribute('role', 'tab');
    await expect(poolTab).toHaveAttribute('aria-controls', 'panel-pool');
    await expect(poolTab).toHaveAttribute('aria-selected', 'false');
    await expect(poolTab).toHaveAttribute('tabindex', '-1');

    await expect(gardenPanel).toHaveAttribute('role', 'tabpanel');
    await expect(gardenPanel).toHaveAttribute('aria-labelledby', 'tab-garden');
    await expect(gardenPanel).toHaveAttribute('tabindex', '0');
    await expect(gardenPanel).toHaveAttribute('data-active', 'true');
    await expect(gardenPanel).toBeVisible();

    await expect(poolPanel).toHaveAttribute('role', 'tabpanel');
    await expect(poolPanel).toHaveAttribute('aria-labelledby', 'tab-pool');
    await expect(poolPanel).toHaveAttribute('tabindex', '0');
    await expect(poolPanel).toHaveAttribute('data-active', 'false');
    await expect(poolPanel).toBeHidden();
  });

  test('moves selection with arrow keys, Home and End while focus stays on the tab', async ({
    page,
  }) => {
    await page.goto('/');

    const gardenTab = page.locator(GARDEN_TAB);
    const poolTab = page.locator(POOL_TAB);

    await gardenTab.focus();
    await expect(gardenTab).toBeFocused();

    await page.keyboard.press('ArrowRight');
    await expect(poolTab).toHaveAttribute('aria-selected', 'true');
    await expect(poolTab).toHaveAttribute('tabindex', '0');
    await expect(poolTab).toBeFocused();
    await expect(page.locator(GARDEN_PANEL)).toBeHidden();
    await expect(page.locator(POOL_PANEL)).toBeVisible();

    // ArrowRight wraps from the last tab to the first.
    await page.keyboard.press('ArrowRight');
    await expect(gardenTab).toHaveAttribute('aria-selected', 'true');
    await expect(gardenTab).toBeFocused();
    await expect(page.locator(GARDEN_PANEL)).toBeVisible();

    // ArrowLeft wraps from the first tab to the last.
    await page.keyboard.press('ArrowLeft');
    await expect(poolTab).toHaveAttribute('aria-selected', 'true');
    await expect(poolTab).toBeFocused();

    await page.keyboard.press('Home');
    await expect(gardenTab).toHaveAttribute('aria-selected', 'true');
    await expect(gardenTab).toHaveAttribute('tabindex', '0');
    await expect(gardenTab).toBeFocused();

    await page.keyboard.press('End');
    await expect(poolTab).toHaveAttribute('aria-selected', 'true');
    await expect(poolTab).toHaveAttribute('tabindex', '0');
    await expect(poolTab).toBeFocused();
    await expect(page.locator(GARDEN_PANEL)).toBeHidden();
    await expect(page.locator(POOL_PANEL)).toBeVisible();
  });

  test('each panel links to its own detail route and contextual planner', async ({ page }) => {
    await page.goto('/');

    const gardenPanel = page.locator(GARDEN_PANEL);
    await expect(gardenPanel.getByRole('link', { name: 'View the Garden Suite' })).toHaveAttribute(
      'href',
      '/stay/garden-suite',
    );
    await expect(gardenPanel.getByRole('link', { name: 'Plan your stay' })).toHaveAttribute(
      'href',
      '/inquire?stay=garden-suite',
    );

    await page.locator(POOL_TAB).click();
    const poolPanel = page.locator(POOL_PANEL);
    await expect(poolPanel.getByRole('link', { name: 'View the Pool Residence' })).toHaveAttribute(
      'href',
      '/stay/pool-residence',
    );
    await expect(poolPanel.getByRole('link', { name: 'Plan your stay' })).toHaveAttribute(
      'href',
      '/inquire?stay=pool-residence',
    );
  });

  test('the jump control selects the other suite and moves focus to its tab', async ({ page }) => {
    await page.goto('/');

    await page.locator(GARDEN_PANEL).getByRole('button', { name: /Next: Pool Residence/ }).click();

    await expect(page.locator(POOL_TAB)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator(POOL_TAB)).toBeFocused();
    await expect(page.locator(POOL_PANEL)).toBeVisible();
    await expect(page.locator(GARDEN_PANEL)).toBeHidden();

    await page.locator(POOL_PANEL).getByRole('button', { name: /Previous: Garden Suite/ }).click();

    await expect(page.locator(GARDEN_TAB)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator(GARDEN_TAB)).toBeFocused();
    await expect(page.locator(GARDEN_PANEL)).toBeVisible();
  });

  test('accepts a suite deep link and replaces the hash without scrolling', async ({ page }) => {
    await page.goto('/#suite-pool');

    await expect(page.locator(POOL_TAB)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator(POOL_PANEL)).toBeVisible();
    await expect(page.locator(GARDEN_PANEL)).toBeHidden();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    const gardenTab = page.locator(GARDEN_TAB);
    await gardenTab.scrollIntoViewIfNeeded();
    await gardenTab.click();
    await expect(page).toHaveURL(/#suite-garden$/);

    const scrollY = await page.evaluate(() => window.scrollY);
    await page.locator(POOL_TAB).click();
    await expect(page).toHaveURL(/#suite-pool$/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY);
  });

  test('rapid switching settles on the last selected suite', async ({ page }) => {
    await page.goto('/');

    await page.evaluate(() => {
      for (const selector of ['#tab-pool', '#tab-garden', '#tab-pool', '#tab-garden']) {
        document.querySelector<HTMLButtonElement>(selector)?.click();
      }
    });

    await expect(page.locator(GARDEN_TAB)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator(GARDEN_PANEL)).toBeVisible();
    await expect(page.locator(POOL_PANEL)).toBeHidden();
  });

  test.describe('touch', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('a tap selects the other suite', async ({ page }) => {
      await page.goto('/');

      await page.locator(POOL_TAB).tap();
      await expect(page.locator(POOL_TAB)).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator(POOL_PANEL)).toBeVisible();

      await page.locator(GARDEN_TAB).tap();
      await expect(page.locator(GARDEN_TAB)).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator(GARDEN_PANEL)).toBeVisible();
    });
  });

  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('the switcher still selects and reveals the requested panel', async ({ page }) => {
      await page.goto('/');

      await page.locator(POOL_TAB).click();
      await expect(page.locator(POOL_PANEL)).toBeVisible();
      await expect(page.locator(POOL_TAB)).toHaveAttribute('aria-selected', 'true');

      await expect
        .poll(() => page.evaluate(() => document.getAnimations().length))
        .toBe(0);
    });
  });

  test.describe('with JavaScript disabled', () => {
    test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });

    test('both panels and detail links remain visible while the tablist is hidden', async ({
      page,
    }) => {
      await page.goto('/');

      await expect(page.getByRole('tablist', { name: 'Suites' })).toBeHidden();
      await expect(page.getByRole('tabpanel')).toHaveCount(2);
      await expect(page.locator(GARDEN_PANEL)).toBeVisible();
      await expect(page.locator(POOL_PANEL)).toBeVisible();

      await expect(
        page.locator(GARDEN_PANEL).getByRole('link', { name: 'View the Garden Suite' }),
      ).toBeVisible();
      await expect(
        page.locator(POOL_PANEL).getByRole('link', { name: 'View the Pool Residence' }),
      ).toBeVisible();
      await expect(
        page.locator(GARDEN_PANEL).getByRole('link', { name: 'Plan your stay' }),
      ).toBeVisible();
      await expect(
        page.locator(POOL_PANEL).getByRole('link', { name: 'Plan your stay' }),
      ).toBeVisible();
    });
  });
});

test.describe('homepage suite switcher overflow', () => {
  for (const width of [320, 390] as const) {
    test(`no horizontal overflow at ${width}px with both panels available`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 800 : 844 });
      await page.goto('/');
      await page.locator(POOL_TAB).click();
      await expect(page.locator(POOL_PANEL)).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });
  }
});
