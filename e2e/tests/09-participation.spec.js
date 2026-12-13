const { test, expect } = require('@playwright/test');
const { admin, login, apiSession, uniqueEmail, registerViaApi, createEventViaApi, retireEvent, watchConsole, RUN } = require('./helpers');

test('save an event, pick seats, claim a waiting-list offer and verify a QR ticket', async ({ page, playwright, baseURL }) => {
  const errors = watchConsole(page);
  const event = await createEventViaApi(playwright, baseURL, {
    title: `E2E Seat Offers ${RUN}`, seatRows: 1, seatsPerRow: 4, price: 0,
  });
  const password = 'GroupTest123';
  const owner = uniqueEmail('seat-owner');
  const guest = uniqueEmail('seat-waiting');
  await registerViaApi(playwright, baseURL, owner, password);
  await registerViaApi(playwright, baseURL, guest, password);
  const buyer = await apiSession(playwright, baseURL, owner, password);
  try {
    const eventUrl = '/event.html?id=' + event.id;
    await login(page, guest, password);
    await page.goto(eventUrl);
    await expect(page.getByRole('button', { name: 'Select seats to continue' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Suggest seats' })).toHaveCount(0);
    await expect(page.locator('button.seat.selected')).toHaveCount(0);
    await page.getByRole('button', { name: 'Row A, seat 2', exact: true }).click();
    await page.getByRole('button', { name: 'Row A, seat 3', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Continue with 2 seats' })).toBeEnabled();
    await expect(page.locator('button.seat.selected')).toHaveCount(2);
    await expect(page.locator('[data-seat=A2]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-seat=A3]')).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Save ' + event.title + ' to wishlist' }).click();
    await expect(page.locator('[data-save-event]')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', { name: 'Wishlist' }).click();
    await expect(page.getByRole('link', { name: new RegExp(event.title) })).toBeVisible();

    const taken = await buyer.call('POST', '/api/bookings', { eventId: event.id, seats: ['A1', 'A2', 'A3', 'A4'] });
    expect(taken.status).toBe(201);
    await page.goto(eventUrl);
    await page.getByLabel('Tickets needed').selectOption('2');
    await page.getByRole('button', { name: 'Notify me' }).click();
    await expect(page.getByText("You're on the waiting list", { exact: true })).toBeVisible();

    const ref = taken.body.data.booking.reference;
    const cancelled = await buyer.call('POST', '/api/bookings/' + ref + '/cancel', {});
    expect(cancelled.status).toBe(200);

    const desktop = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('link', { name: /Notifications/ }).click();
    await expect(page.getByText('Tickets available', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'View offer' }).click();
    await page.getByRole('button', { name: 'Accept free tickets' }).click();
    await expect(page.getByRole('heading', { name: 'Entry tickets' })).toBeVisible();
    await page.getByRole('button', { name: 'Show QR codes' }).click();
    await expect(page.locator('.qr-pass')).toHaveCount(2);
    const qr = await page.locator('.qr-pass img').first().getAttribute('src');
    const pdf = await page.request.get(await page.getByRole('link', { name: 'Download tickets (PDF)' }).getAttribute('href'));
    expect(pdf.headers()['content-type']).toBe('application/pdf');

    await page.setViewportSize(desktop);
    await page.context().clearCookies();
    await login(page, admin.email, admin.password);
    await page.goto('/admin/event.html?id=' + event.id);
    await page.getByRole('link', { name: 'Ticket check-in' }).click();
    await page.getByLabel('Upload QR image').setInputFiles({
      name: 'ticket.png', mimeType: 'image/png', buffer: Buffer.from(qr.split(',')[1], 'base64'),
    });
    await expect(page.getByRole('heading', { name: 'Valid ticket' })).toBeVisible();
    await expect(page.getByText('Check-in opens', { exact: false })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await buyer.dispose();
    await retireEvent(playwright, baseURL, event.id);
  }
});
