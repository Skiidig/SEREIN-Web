import { expect, test } from '@playwright/test';

test('the solid header CTA keeps its label visible on hover at the top of the page', async ({ page }) => {
  await page.goto('/suites');
  const plan = page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Plan your stay' });
  await plan.hover();
  await expect(plan).toHaveCSS('background-color', 'rgb(28, 38, 33)');
  await expect(plan).toHaveCSS('color', 'rgb(244, 241, 234)');
});

test('the planner never submits selections through the browser without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto('/inquire');
    await page.getByRole('spinbutton', { name: 'Number of guests' }).fill('2');
    await expect(page.getByRole('button', { name: 'Review stay summary' })).toBeDisabled();
    await page.getByRole('spinbutton', { name: 'Number of guests' }).press('Enter');
    await expect(page).toHaveURL(/\/inquire\/?$/);
    await expect(page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Suites' })).toBeVisible();
  } finally {
    await context.close();
  }
});
