const { test, expect } = require('@playwright/test');

test('featured controls keep the event title and booking link together', async ({ page }) => {
  await page.route('**/api/home', async route => {
    const response = await route.fetch();
    const json = await response.json();
    const event = {
      startsAt: '2027-03-13T18:00', city: 'Pune', venueName: 'City Hall',
      categoryName: 'Music', ticketPrice: 250, bookable: true, featured: true,
    };
    json.data.featured = [
      { ...event, id: 901, title: 'Evening concert' },
      { ...event, id: 902, title: 'Sunday performance' },
    ];
    await route.fulfill({ response, json });
  });
  await page.goto('/');
  const title = page.locator('#featured h2');
  const link = page.locator('#featured a');
  await expect(title).toHaveText('Evening concert');
  await page.getByRole('button', { name: 'Next featured event' }).click();
  await expect(title).toHaveText('Sunday performance');
  await expect(link).toHaveAttribute('href', '/event.html?id=902');
  await page.keyboard.press('ArrowLeft');
  await expect(title).toHaveText('Evening concert');
  await expect(link).toHaveAttribute('href', '/event.html?id=901');
  await page.getByRole('button', { name: 'Previous featured event' }).click();
  await expect(title).toHaveText('Sunday performance');
});

test('list mode persists on reload and keeps the same event links', async ({ page }) => {
  await page.goto('/events.html');
  const first = page.locator('#results .event-row').first();
  await expect(first).toBeVisible();
  const href = await first.getAttribute('href');
  await page.getByRole('button', { name: 'List view' }).click();
  await expect(page.locator('#results')).toHaveClass(/list-view/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true');
  await expect(first).toHaveAttribute('href', href);
  await page.getByRole('button', { name: 'Grid view' }).click();
  await expect(page.locator('#results')).not.toHaveClass(/list-view/);
  await expect(first).toHaveAttribute('href', href);
});

test('mobile menu draws its icons and restores focus on Escape', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await expect(menu.locator('use[href$="#menu"]')).toBeVisible();
  await menu.click();
  await expect(menu.locator('use[href$="#x"]')).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await expect(page.locator('#main-nav')).toBeHidden();
});

test('mobile filters close on submission and preserve the chosen view', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/events.html');
  await page.getByRole('button', { name: 'List view' }).click();
  const toggle = page.locator('.filters-toggle');
  await toggle.click();
  await page.locator('#f-group').fill('2');
  await page.getByRole('button', { name: 'Show results' }).click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#filters')).toBeHidden();
  await expect(page.locator('#results')).toHaveClass(/list-view/);
  await expect(page).toHaveURL(/minTickets=2/);
  await expect(page.locator('#active-filters [data-remove="minTickets"]')).toBeVisible();
});

test('review stars support mouse and keyboard selection and submit the chosen score', async ({ page }) => {
  await page.route('**/api/events/901', route => route.fulfill({ json: { success: true, data: {
    id: 901, title: 'Evening concert', categoryName: 'Music', displayStatus: 'COMPLETED',
    displayStatusLabel: 'Completed', startsAt: '2026-01-01T18:00', endsAt: '2026-01-01T20:00',
    city: 'Pune', venueName: 'City Hall', ticketPrice: 250, capacity: 40, ticketsSold: 28,
  } } }));
  let review;
  await page.route('**/api/events/901/reviews', route => route.fulfill({ json: { success: true, data: {
    eligible: true, average: review?.rating ?? 0, reviews: review ? [{ ...review, mine: true, updatedAt: '2026-01-02T18:00' }] : [],
  } } }));
  await page.route('**/api/me/reviews/901', route => {
    review = route.request().postDataJSON();
    return route.fulfill({ json: { success: true, message: 'Saved' } });
  });
  await page.goto('/event.html?id=901');
  await page.locator('.review-stars label').nth(2).click();
  await expect(page.getByRole('radio', { name: '3 stars' })).toBeChecked();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: '4 stars' })).toBeChecked();
  await page.getByLabel('Your review').fill('Enjoyed the show.');
  await page.getByRole('button', { name: 'Save review' }).click();
  await expect(page.locator('.review-list')).toContainText('Enjoyed the show.');
  expect(review).toEqual({ rating: 4, body: 'Enjoyed the show.' });
  await expect(page.getByRole('radio', { name: '4 stars' })).toBeChecked();
});
