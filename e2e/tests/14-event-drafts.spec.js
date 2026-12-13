const { test, expect } = require('@playwright/test');
const { admin, isoLocal, login, retireEvent, RUN, watchConsole } = require('./helpers');

test('admin previews a private seat layout and publishes the draft', async ({ page, playwright, baseURL }) => {
  const errors = watchConsole(page);
  const title = `E2E draft event ${RUN}`;
  await login(page, admin.email, admin.password);
  await page.goto('/admin/event-form.html');
  await page.fill('#title', title);
  await page.fill('#description', 'A private event prepared for the draft and publish test.');
  await page.selectOption('#categoryId', { label: 'Music' });
  await page.fill('#venueName', 'Draft Theatre');
  await page.fill('#city', 'Draft City');
  await page.fill('#startsAt', isoLocal(15, 19));
  await page.fill('#endsAt', isoLocal(15, 22));
  await page.fill('#ticketPrice', '450');
  await page.selectOption('#seatingType', 'RESERVED');
  await page.fill('#seatRows', '2');
  await page.fill('#seatsPerRow', '12');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/admin\/event\.html\?id=\d+/);
  const id = new URL(page.url()).searchParams.get('id');
  const publicUrl = `/event.html?id=${id}`;
  try {
    await expect(page.getByText('Draft', { exact: true })).toBeVisible();
    await page.goto('/admin/events.html');
    await page.selectOption('#a-status', 'DRAFT');
    await page.getByRole('link', { name: title }).click();
    await page.getByRole('link', { name: 'Preview draft' }).click();
    await expect(page.getByText('Draft preview', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Seat map' }).locator('.seat')).toHaveCount(24);
    await expect(page.locator('.seatmap .aisle')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Book tickets' })).toHaveCount(0);
    expect((await page.request.get(`/api/events/${id}`)).status()).toBe(404);

    await page.getByRole('link', { name: 'Back to draft' }).click();
    await page.getByRole('link', { name: 'Edit draft' }).click();
    await page.fill('#seatsPerRow', '10');
    await page.getByRole('button', { name: 'Save draft' }).click();
    await page.getByRole('link', { name: 'Preview draft' }).click();
    await expect(page.getByRole('region', { name: 'Seat map' }).locator('.seat')).toHaveCount(20);
    await page.getByRole('link', { name: 'Back to draft' }).click();
    await page.getByRole('button', { name: 'Publish event' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Publish event' }).click();
    await expect(page.getByRole('link', { name: 'View public page' })).toBeVisible();

    await page.goto(publicUrl);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Row B, seat 10' })).toBeEnabled();
    await expect(page.getByText('Draft preview', { exact: true })).toHaveCount(0);
    expect(errors, errors.join('\n')).toEqual([]);
  } finally {
    await retireEvent(playwright, baseURL, id);
  }
});
