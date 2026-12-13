const { test, expect } = require('@playwright/test');

test('settings persist across pages and respect explicit search filters', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Dark', { exact: true }).check();
  await page.getByRole('switch', { name: 'Reduce motion' }).check();
  await page.selectOption('#clock', '24');
  await page.selectOption('#city', { index: 1 });
  const city = await page.locator('#city').inputValue();
  await page.selectOption('#tickets', '3');
  await page.reload();
  await expect(page.locator('#city')).toHaveValue(city);
  await expect(page.locator('#clock')).toHaveValue('24');
  await expect(page.getByRole('switch')).toBeChecked();

  await page.click('#main-nav a[href="/"]');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#home-city')).toHaveValue(city);
  await expect(page.locator('#home-group')).toHaveValue('3');
  await expect(page.locator('#upcoming .event-meta > span:first-child').first()).toContainText(/· \d\d:\d\d$/);
  await page.click('#main-nav a[href="/events.html"]');
  await expect(page.locator('#f-city')).toHaveValue(city);
  await expect(page.locator('#f-group')).toHaveValue('3');
  await page.click('[data-clear-all]');
  await expect(page.locator('[data-remove]')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#result-count')).toContainText('found');
  await expect(page.locator('#f-city')).toHaveValue('');
  await page.goto('/events.html?minTickets=2');
  await expect(page.locator('[data-remove="minTickets"]')).toBeVisible();
  await expect(page.locator('#f-group')).toHaveValue('2');
  await expect(page.locator('#f-city')).toHaveValue('');

  await page.getByRole('link', { name: 'Settings' }).click();
  await page.click('#reset-settings');
  await page.click('dialog [data-ok]');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('#tickets')).toHaveValue('');
  await expect(page.locator('#city')).toHaveValue('');
  await expect(page.getByRole('switch')).not.toBeChecked();
});
