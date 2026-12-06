import { expect, test } from '@playwright/test';

import { ROUTES } from './helpers';

test.describe('navigation and document structure', () => {
  for (const route of ROUTES) {
    test(`${route} renders inside a complete landmark structure`, async ({ page }) => {
      await page.goto(route);

      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.locator('header.site-header')).toBeVisible();
      await expect(page.locator('main#main-content')).toBeVisible();
      await expect(page.locator('footer.site-footer')).toBeVisible();
      await expect(page.locator('h1')).toHaveCount(1);

      const headingLevels = await page.locator('h1, h2, h3').evaluateAll((nodes) =>
        nodes.map((node) => Number(node.tagName.slice(1))),
      );
      // No heading level may be skipped as the outline descends.
      headingLevels.forEach((level, index) => {
        if (index === 0) return;
        expect(level - headingLevels[index - 1]!).toBeLessThanOrEqual(1);
      });

      await expect(page).toHaveTitle(/SEREIN/);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    });
  }

  test('primary navigation reaches every in-scope route', async ({ page }) => {
    await page.goto('/');
    const nav = page.locator('nav[aria-label="Primary"]');

    await expect(nav.getByRole('link', { name: 'The Retreat', exact: true })).toHaveAttribute(
      'href',
      '/',
    );
    await expect(nav.getByRole('link', { name: 'Suites', exact: true })).toHaveAttribute(
      'href',
      '/suites',
    );
    await expect(nav.getByRole('link', { name: 'Garden Suite' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Pool Residence' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Experience' })).toHaveAttribute(
      'href',
      '/#experiences',
    );
    await expect(nav.getByRole('link', { name: 'Plan your stay' })).toHaveAttribute(
      'href',
      '/inquire',
    );

    for (const [label, path] of [
      ['Suites', '/suites'],
      ['Experience', '/'],
      ['Plan your stay', '/inquire'],
      ['The Retreat', '/'],
    ] as const) {
      // The primary navigation belongs to the retreat pages. The planner uses
      // the reference's compact three-part header instead, so each destination
      // is exercised from the page that actually carries the navigation.
      await page.goto('/');
      await page.waitForFunction(() => {
        const nav = document.querySelector('#primary-nav');
        const toggle = document.querySelector<HTMLElement>('.nav-toggle');
        const navShown =
          !!nav &&
          getComputedStyle(nav).visibility !== 'hidden' &&
          nav.getBoundingClientRect().height > 0;
        const toggleEnhanced = !!toggle && !toggle.hasAttribute('hidden');
        return navShown || toggleEnhanced;
      });

      const toggle = page.locator('.nav-toggle');
      if (await toggle.isVisible()) {
        await toggle.click();
        await expect(page.locator('#primary-nav')).toBeVisible();
      }
      await nav.getByRole('link', { name: label }).click();
      await expect(page).toHaveURL(
        new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(#.*)?$`),
      );
    }
  });

  test('the desktop planner presents the compact three-part header without a menu control', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/inquire');

    const header = page.locator('header.site-header');
    await expect(header).toBeVisible();
    await expect(header.getByRole('link', { name: 'Back to SEREIN' })).toHaveAttribute(
      'href',
      '/',
    );
    await expect(header.locator('.wordmark')).toHaveAttribute('href', '/');
    await expect(header).toContainText('Ubud, Bali');
    await expect(header.locator('.nav-toggle')).toBeHidden();
    await expect(page.locator('#primary-nav')).toBeHidden();
  });

  test('the planner keeps its full navigation on a narrow screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/inquire');

    const toggle = page.locator('.nav-toggle');
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(page.locator('#primary-nav')).toBeVisible();
    await page.locator('#primary-nav').getByRole('link', { name: 'Suites' }).click();
    await expect(page).toHaveURL(/\/suites\/?$/);
  });

  test('marks the current page in the primary navigation', async ({ page }) => {
    await page.goto('/suites');
    await expect(
      page.locator('nav[aria-label="Primary"] a[aria-current="page"]'),
    ).toHaveText('Suites');

    await page.goto('/stay/pool-residence');
    await expect(
      page.locator('nav[aria-label="Primary"] a[aria-current="page"]'),
    ).toHaveText('Suites');

    await page.goto('/stay/garden-suite');
    await expect(
      page.locator('nav[aria-label="Primary"] a[aria-current="page"]'),
    ).toHaveText('Suites');
  });

  test('suites overview presents both suites with preselected planner and detail links', async ({
    page,
  }) => {
    await page.goto('/');
    await page.locator('#suites').getByRole('link', { name: 'Compare all suites' }).click();
    await expect(page).toHaveURL(/\/suites\/?$/);

    await expect(page.getByRole('heading', { name: 'Two ways to stay.' })).toBeVisible();
    await expect(page.getByText('IDR 2,400,000')).toBeVisible();
    await expect(page.getByText('IDR 4,200,000')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Plan your stay' }).nth(1)).toHaveAttribute(
      'href',
      '/inquire?stay=garden-suite',
    );
    await expect(page.getByRole('link', { name: 'Plan your stay' }).nth(2)).toHaveAttribute(
      'href',
      '/inquire?stay=pool-residence',
    );
    await expect(page.getByRole('link', { name: 'View Garden Suite' })).toHaveAttribute(
      'href',
      '/stay/garden-suite',
    );
    await expect(page.getByRole('link', { name: 'View Pool Residence' })).toHaveAttribute(
      'href',
      '/stay/pool-residence',
    );
  });

  test('accommodation pages link to the alternative category and the planner', async ({ page }) => {
    await page.goto('/stay/garden-suite');
    await expect(page.getByRole('link', { name: 'Compare the Pool Residence' })).toHaveAttribute(
      'href',
      '/stay/pool-residence',
    );
    await expect(page.getByRole('link', { name: 'All suites' })).toHaveAttribute('href', '/suites');
    await expect(page.getByRole('link', { name: 'Plan your stay' }).nth(1)).toHaveAttribute(
      'href',
      '/inquire?stay=garden-suite',
    );
  });

  test('the footer carries the concept and non-reservation disclosures', async ({ page }) => {
    await page.goto('/');
    const footer = page.locator('footer.site-footer');
    await expect(footer).toContainText('fictional property');
    await expect(footer).toContainText('No reservation has been made');
  });
});

test.describe('mobile navigation', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('menu toggles open and closed with the button', async ({ page }) => {
    await page.goto('/');
    const toggle = page.locator('.nav-toggle');
    const nav = page.locator('#primary-nav');

    await expect(toggle).toBeVisible();
    await expect(nav).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(nav).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Plan your stay' })).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();
  });

  test('escape closes the menu and returns focus to the toggle', async ({ page }) => {
    await page.goto('/');
    const toggle = page.locator('.nav-toggle');

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await page.keyboard.press('Escape');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
  });

  test('a navigation link inside the open menu navigates', async ({ page }) => {
    await page.goto('/');
    await page.locator('.nav-toggle').click();
    await page.locator('#primary-nav').getByRole('link', { name: 'Suites' }).click();
    await expect(page).toHaveURL(/\/suites\/?$/);
  });
});
