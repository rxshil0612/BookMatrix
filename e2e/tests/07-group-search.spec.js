const { test, expect } = require('@playwright/test');
const { admin, apiSession, uniqueEmail, registerViaApi, createEventViaApi, retireEvent, RUN } = require('./helpers');

test('group search follows holds while dashboard sales follow confirmations', async ({ page, playwright, baseURL }) => {
  const title = `E2E Quartet ${RUN}`;
  const email = uniqueEmail('quartet');
  await registerViaApi(playwright, baseURL, email, 'GroupTest123');
  const customer = await apiSession(playwright, baseURL, email, 'GroupTest123');
  const manager = await apiSession(playwright, baseURL, admin.email, admin.password);
  const event = await createEventViaApi(playwright, baseURL, { title, price: 250, capacity: 4 });
  async function dashboard() {
    const res = await manager.call('GET', '/api/admin/dashboard');
    expect(res.status).toBe(200);
    return res.body.data;
  }
  try {
    await page.goto('/');
    await page.fill('#home-q', title);
    await page.fill('#home-group', '4');
    await page.click('#home-search button');
    await expect(page.locator('#f-group')).toHaveValue('4');
    await expect(page.locator('#results .event-row')).toHaveCount(1);
    for (const invalid of ['0', '-2', '11', 'two']) {
      const result = await customer.call('GET', '/api/events?minTickets=' + invalid);
      expect(result.status).toBe(400);
    }
    const before = await dashboard();
    const hold = await customer.call('POST', '/api/bookings', { eventId: event.id, quantity: 2 });
    expect(hold.status).toBe(201);
    const path = '/api/bookings/' + hold.body.data.booking.reference;
    await page.reload();
    await expect(page.locator('#results')).toContainText('Nothing matches');
    await page.click('[data-remove="minTickets"]');
    await expect(page.locator('#results .event-row')).toHaveCount(1);
    const pending = await dashboard();
    expect(pending.counts.held_tickets).toBe(before.counts.held_tickets + 2);
    expect(pending.ticketsByCategory.Music).toBe(before.ticketsByCategory.Music);
    expect(pending.topEvents.some(e => e.eventId === event.id)).toBe(false);
    const pay = await customer.call('POST', path + '/pay', { method: 'UPI', upiId: 'quartet@bank' });
    expect(pay.status).toBe(200);
    const confirmed = await dashboard();
    expect(confirmed.ticketsByCategory.Music).toBe(before.ticketsByCategory.Music + 2);
    expect(confirmed.counts.held_tickets).toBe(before.counts.held_tickets);
    expect(confirmed.revenue).toBe(before.revenue + 500);
    expect((await customer.call('POST', path + '/cancel', {})).status).toBe(200);
    await page.fill('#f-group', '4');
    await expect(page.locator('[data-remove="minTickets"]')).toBeVisible();
    await expect(page.locator('#results .event-row')).toHaveCount(1);
    const after = await dashboard();
    expect(after.ticketsByCategory.Music).toBe(before.ticketsByCategory.Music);
    expect(after.revenue).toBe(before.revenue);
    expect(after.refunded).toBe(before.refunded + 500);
  } finally {
    await customer.dispose();
    await manager.dispose();
    await retireEvent(playwright, baseURL, event.id);
  }
});

test('two members requesting A1 concurrently receive only one hold', async ({ playwright, baseURL }) => {
  const event = await createEventViaApi(playwright, baseURL, {
    title: `E2E Front Row ${RUN}`, seatRows: 1, seatsPerRow: 4, capacity: 4, price: 200,
  });
  const clients = [];
  try {
    for (const prefix of ['first', 'second']) {
      const email = uniqueEmail(prefix);
      await registerViaApi(playwright, baseURL, email, 'SeatTest123');
      clients.push(await apiSession(playwright, baseURL, email, 'SeatTest123'));
    }
    const attempts = await Promise.all(clients.map(user => user.call('POST', '/api/bookings', {
      eventId: event.id, quantity: 1, seats: ['A1'],
    })));
    expect(attempts.map(r => r.status).sort()).toEqual([201, 409]);
    expect(attempts.find(r => r.status === 409).body.error.code).toBe('SEATS_TAKEN');
    const seats = async () => (await clients[0].call('GET', `/api/events/${event.id}/seats`)).body.data.taken;
    expect(await seats()).toEqual(['A1']);
    const winner = attempts.findIndex(r => r.status === 201);
    const ref = attempts[winner].body.data.booking.reference;
    expect((await clients[winner].call('POST', `/api/bookings/${ref}/cancel`, {})).status).toBe(200);
    expect(await seats()).toEqual([]);
  } finally {
    await Promise.all(clients.map(user => user.dispose()));
    await retireEvent(playwright, baseURL, event.id);
  }
});
