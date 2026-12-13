const { test, expect } = require('@playwright/test');
const {
  RUN, apiSession, createEventViaApi, login, payWithTestCard, registerViaApi, uniqueEmail, watchConsole,
} = require('./helpers');

test('a paid waitlist offer confirms the held seats and issues two QR tickets', async ({ page, playwright, baseURL }) => {
  const errors = watchConsole(page);
  const event = await createEventViaApi(playwright, baseURL, {
    title: `E2E Paid Waitlist ${RUN}`, price: 350, seatRows: 1, seatsPerRow: 4,
  });
  const password = 'GroupTest123';
  const firstBuyerEmail = uniqueEmail('paid-waitlist-buyer');
  const guestEmail = uniqueEmail('paid-waitlist-guest');
  await registerViaApi(playwright, baseURL, firstBuyerEmail, password);
  await registerViaApi(playwright, baseURL, guestEmail, password);
  const buyer = await apiSession(playwright, baseURL, firstBuyerEmail, password);
  const guest = await apiSession(playwright, baseURL, guestEmail, password);
  const eventUrl = `/event.html?id=${event.id}`;
  const demoUpi = { method: 'UPI', upiId: 'waitlist@okbank' };
  let originalReference;
  let offerReference;
  let seats;

  try {
    await test.step('sell out the event and join the waiting list for two seats', async () => {
      const held = await buyer.call('POST', '/api/bookings', { eventId: event.id, seats: ['A1', 'A2', 'A3', 'A4'] });
      expect(held.status).toBe(201);
      originalReference = held.body.data.booking.reference;
      const payment = await buyer.call('POST', `/api/bookings/${originalReference}/pay`, demoUpi);
      expect(payment.status).toBe(200);
      expect(payment.body.data.booking.status).toBe('CONFIRMED');

      await login(page, guestEmail, password);
      await page.goto(eventUrl);
      await page.getByLabel('Tickets needed').selectOption('2');
      await page.getByRole('button', { name: 'Notify me' }).click();
      await expect(page.getByText("You're on the waiting list", { exact: true })).toBeVisible();
    });

    await test.step('release the sold seats and open the two-seat offer from notifications', async () => {
      const cancelled = await buyer.call('POST', `/api/bookings/${originalReference}/cancel`, {});
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.data.status).toBe('CANCELLED');

      await page.getByRole('link', { name: 'Notifications', exact: true }).click();
      await expect(page.getByText('Tickets available', { exact: true })).toBeVisible();
      await page.getByRole('link', { name: 'View offer' }).click();
      await expect(page).toHaveURL(/\/booking\.html\?ref=BM/);
      offerReference = new URL(page.url()).searchParams.get('ref');
      expect(offerReference).not.toBe(originalReference);

      const offer = await guest.call('GET', `/api/bookings/${offerReference}`);
      expect(offer.status).toBe(200);
      expect(offer.body.data).toMatchObject({ eventId: event.id, quantity: 2, status: 'PENDING_PAYMENT', payable: true });
      seats = offer.body.data.seatLabels.split(', ');
      expect(new Set(seats).size).toBe(2);
      const map = await guest.call('GET', `/api/events/${event.id}/seats`);
      expect(map.body.data).toMatchObject({ available: 2, taken: seats });
    });

    await test.step('pay once for the offer and open two QR passes', async () => {
      await page.getByRole('link', { name: 'Complete payment' }).click();
      expect(await payWithTestCard(page)).toBe(offerReference);
      const retry = await guest.call('POST', `/api/bookings/${offerReference}/pay`, demoUpi);
      expect(retry.status).toBe(409);
      const confirmed = await guest.call('GET', `/api/bookings/${offerReference}`);
      expect(confirmed.status).toBe(200);
      expect(confirmed.body.data).toMatchObject({ status: 'CONFIRMED', quantity: 2, seatLabels: seats.join(', ') });
      expect(confirmed.body.data.payments).toEqual([
        expect.objectContaining({ kind: 'CHARGE', status: 'SUCCEEDED', amount: 700 }),
      ]);

      await page.getByRole('link', { name: 'View booking', exact: true }).click();
      await page.getByRole('button', { name: 'Show QR codes' }).click();
      const qrImages = page.locator('.qr-pass img');
      await expect(qrImages).toHaveCount(2);
      const sources = await qrImages.evaluateAll(images => images.map(image => image.src));
      expect(sources.every(source => source.startsWith('data:image/png;base64,'))).toBe(true);
      expect(new Set(sources).size).toBe(2);

      const map = await guest.call('GET', `/api/events/${event.id}/seats`);
      expect(map.body.data).toMatchObject({ available: 2, taken: seats });
    });
    expect(errors, errors.join('\n')).toEqual([]);
  } finally {
    await guest.dispose();
    await buyer.dispose();
  }
});
