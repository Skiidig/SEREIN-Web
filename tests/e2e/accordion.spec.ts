import { expect, test } from '@playwright/test';

const PANELS = '.accordion details';
const SUMMARIES = '.accordion summary';

test.describe('Good to Know accordion — single open panel', () => {
  test('opening a panel closes the previously open panel', async ({ page }) => {
    await page.goto('/');

    const panels = page.locator(PANELS);
    const openPanels = page.locator(`${PANELS}[open]`);

    await expect(panels).toHaveCount(6);
    await expect(openPanels).toHaveCount(1);
    await expect(panels.nth(0)).toHaveAttribute('open', '');

    await page.locator(SUMMARIES).nth(1).click();
    await expect(panels.nth(1)).toHaveAttribute('open', '');
    await expect(panels.nth(0)).not.toHaveAttribute('open', '');
    await expect(openPanels).toHaveCount(1);

    await page.locator(SUMMARIES).nth(2).click();
    await expect(panels.nth(2)).toHaveAttribute('open', '');
    await expect(panels.nth(1)).not.toHaveAttribute('open', '');
    await expect(openPanels).toHaveCount(1);

    await page.locator('#good-to-know').screenshot({
      path: 'test-results/ser-vis-002/interaction/accordion-single-open.png',
    });
  });

  test('the open panel can be closed again', async ({ page }) => {
    await page.goto('/');

    const panels = page.locator(PANELS);
    await page.locator(SUMMARIES).nth(0).click();

    await expect(panels.nth(0)).not.toHaveAttribute('open', '');
    await expect(page.locator(`${PANELS}[open]`)).toHaveCount(0);
  });

  test('keyboard: Enter and Space toggle without moving focus', async ({ page }) => {
    await page.goto('/');

    const panels = page.locator(PANELS);
    const secondSummary = page.locator(SUMMARIES).nth(1);

    await secondSummary.focus();
    await page.keyboard.press('Enter');

    await expect(panels.nth(1)).toHaveAttribute('open', '');
    await expect(panels.nth(0)).not.toHaveAttribute('open', '');
    await expect(secondSummary).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(panels.nth(1)).not.toHaveAttribute('open', '');
    await expect(secondSummary).toBeFocused();

    await page.keyboard.press('Space');
    await expect(panels.nth(1)).toHaveAttribute('open', '');
    await expect(page.locator(`${PANELS}[open]`)).toHaveCount(1);
    await expect(secondSummary).toBeFocused();
  });

  test.describe('mobile', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('a tap opens one panel and closes the other', async ({ page }) => {
      await page.goto('/');

      const panels = page.locator(PANELS);
      await page.locator(SUMMARIES).nth(3).tap();

      await expect(panels.nth(3)).toHaveAttribute('open', '');
      await expect(panels.nth(0)).not.toHaveAttribute('open', '');
      await expect(page.locator(`${PANELS}[open]`)).toHaveCount(1);
    });
  });

  test('all panels stay operable with JavaScript disabled', async ({ browser }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await page.goto('/');

    const panels = page.locator(PANELS);
    const summaries = page.locator(SUMMARIES);
    await expect(panels).toHaveCount(6);
    await expect(panels.nth(0)).toHaveAttribute('open', '');

    // Order deliberately starts away from the initially open panel.
    for (const index of [1, 2, 3, 4, 5, 0]) {
      await summaries.nth(index).click();
      await expect(panels.nth(index)).toHaveAttribute('open', '');
      await expect(page.locator(`${PANELS}[open]`)).toHaveCount(1);
      await expect(panels.nth(index).locator('.accordion__body')).toBeVisible();
    }

    await context.close();
  });
});
