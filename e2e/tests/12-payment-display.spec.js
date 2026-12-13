const { test, expect } = require('@playwright/test');
const { RUN, admin, apiSession, createEventViaApi, login, logout, registerViaApi, uniqueEmail } = require('./helpers');

test('a released unpaid hold shows no payment due or refund', async ({ page, playwright, baseURL }) => {
  const event = await createEventViaApi(playwright, baseURL, { title: `E2E Released Hold ${RUN}`, price: 250 });
  const email = uniqueEmail('released-hold');
  const password = 'HoldTest123';
  await registerViaApi(playwright, baseURL, email, password);
  const buyer = await apiSession(playwright, baseURL, email, password);
  let reference;
  try {
    const held = await buyer.call('POST', '/api/bookings', { eventId: event.id, quantity: 2 });
    expect(held.status).toBe(201);
    reference = held.body.data.booking.reference;
    expect((await buyer.call('POST', `/api/bookings/${reference}/cancel`, {})).status).toBe(200);
  } finally {
    await buyer.dispose();
  }

  await login(page, email, password);
  await page.goto(`/booking.html?ref=${reference}`);
  const summary = page.locator('#booking-root .summary');
  await expect(summary).toContainText('Booking total');
  await expect(summary).not.toContainText(/Total due|Refunded/);
  await expect(page.getByText('Nothing was charged.', { exact: true })).toBeVisible();

  await logout(page);
  await login(page, admin.email, admin.password);
  await page.goto(`/admin/booking.html?ref=${reference}`);
  const cancellation = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Cancellation' }) });
  await expect(cancellation).toContainText('Nothing was charged.');
  await expect(cancellation).not.toContainText('Refund');
  const receipt = await page.request.get(`/api/bookings/${reference}/receipt`);
  expect(receipt.ok()).toBe(true);
  expect(await receipt.text()).toContain('Nothing was charged.');
});
