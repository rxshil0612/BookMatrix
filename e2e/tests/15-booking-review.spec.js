const { test, expect } = require('@playwright/test');
const { admin, apiSession, uniqueEmail, registerViaApi, login, RUN } = require('./helpers');

const password = 'Review-test-493!';
const local = minutes => {
  const d = new Date(Date.now() + minutes * 60000);
  return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

async function setup({ playwright, baseURL, page }, name, price = 0, minutes = 1440, capacity = 5) {
  const email = uniqueEmail('review');
  await registerViaApi(playwright, baseURL, email, password);
  const staff = await apiSession(playwright, baseURL, admin.email, admin.password);
  const buyer = await apiSession(playwright, baseURL, email, password);
  const form = {
    title: 'E2E ' + name + ' ' + RUN, description: 'Review and checkout regression test.',
    categoryId: 1, venueName: 'Review Hall', city: 'Mumbai', startsAt: local(minutes),
    endsAt: local(minutes + 120), ticketPrice: price, capacity, featured: false,
  };
  const result = await staff.call('POST', '/api/admin/events', form);
  expect(result.status).toBe(201);
  const id = result.body.data.id;
  await login(page, email, password);
  await page.goto('/event.html?id=' + id);
  const update = async changes => {
    const res = await staff.call('PUT', '/api/admin/events/' + id, { ...form, ...changes });
    expect(res.status).toBe(200);
  };
  // The suite teardown retires all events with the E2E prefix.
  return { id, buyer, staff, update, dispose: () => Promise.all([buyer.dispose(), staff.dispose()]) };
}

test('changed mobile retry links to the saved booking without creating another', async ({ page, playwright, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const ctx = await setup({ page, playwright, baseURL }, 'Lost response');
  try {
    let original;
    await page.route('**/api/bookings', async route => {
      const saved = await route.fetch();
      original = (await saved.json()).data.booking;
      await route.abort('failed');
    }, { times: 1 });
    await page.click('[data-review]');
    await page.click('[data-confirm]');
    await page.click('[data-back]');
    await page.fill('#qty', '3');
    await page.click('[data-review]');
    await page.click('[data-confirm]');
    const link = page.getByRole('link', { name: 'View original booking' });
    await expect(link).toHaveAttribute('href', '/booking.html?ref=' + original.reference);
    await expect(page.locator('.success-box')).toHaveCount(0);
    expect((await ctx.buyer.call('GET', '/api/events/' + ctx.id)).body.data.ticketsSold).toBe(1);
  } finally { await ctx.dispose(); }
});

test('a free-to-paid change requires a second confirmation and the checkout deadline follows an edit', async ({ page, playwright, baseURL }) => {
  const ctx = await setup({ page, playwright, baseURL }, 'Changed price');
  try {
    await page.click('[data-review]');
    await expect(page.locator('[data-confirm]')).toHaveText('Confirm booking');
    await ctx.update({ ticketPrice: 900 });
    await page.click('[data-confirm]');
    await expect(page.locator('#booking-area [role=alert]')).toContainText('price changed');
    await expect(page.locator('[data-confirm]')).toContainText('900');
    await expect(page.locator('[data-booking-terms]')).toContainText('up to 10 minutes');
    await expect(page.locator('[data-booking-terms]')).toContainText('cancel before');
    expect((await ctx.buyer.call('GET', '/api/events/' + ctx.id)).body.data.ticketsSold).toBe(0);
    await page.click('[data-confirm]');
    await expect(page.locator('#hold-timer')).toBeVisible();
    await page.fill('#cardName', 'Test Customer');
    await ctx.update({ ticketPrice: 900, startsAt: local(5), endsAt: local(125) });
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.locator('#hold-timer')).toContainText(/held for [0-5]:/);
    await expect(page.locator('#cardName')).toHaveValue('Test Customer');
  } finally { await ctx.dispose(); }
});

test('near-start review shows the shortened deadline and staff cannot cancel after admission', async ({ page, playwright, baseURL }) => {
  const ctx = await setup({ page, playwright, baseURL }, 'Admission', 450, 6);
  try {
    await page.click('[data-review]');
    await expect(page.locator('[data-booking-terms]')).toContainText('before the event starts');
    await expect(page.locator('[data-booking-terms]')).toContainText('cancellation window has closed');
    await page.click('[data-confirm]');
    await expect(page.locator('#hold-timer')).toBeVisible();
    const ref = new URL(page.url()).searchParams.get('ref');
    const path = '/api/bookings/' + ref;
    expect((await ctx.buyer.call('POST', path + '/pay', { method: 'UPI', upiId: 'test@okbank' })).status).toBe(200);
    const { token } = (await ctx.buyer.call('GET', path + '/tickets')).body.data[0];
    expect((await ctx.staff.call('POST', '/api/admin/events/' + ctx.id + '/check-in', { token })).status).toBe(200);
    await page.context().clearCookies();
    await login(page, admin.email, admin.password);
    await page.goto('/admin/booking.html?ref=' + ref);
    await expect(page.locator('#booking-root')).toContainText('already been checked in');
    await expect(page.locator('[data-cancel]')).toHaveCount(0);
  } finally { await ctx.dispose(); }
});

test('a smaller booking explains and removes the old waitlist request without a reload', async ({ page, playwright, baseURL }) => {
  const ctx = await setup({ page, playwright, baseURL }, 'Smaller group', 0, 1440, 3);
  try {
    expect((await ctx.staff.call('POST', '/api/bookings', { eventId: ctx.id, quantity: 2 })).status).toBe(201);
    await page.reload();
    await page.selectOption('#wait-quantity', '3');
    await page.click('#waitlist-panel [type=submit]');
    await expect(page.locator('[data-leave]')).toBeVisible();
    await page.click('[data-review]');
    await expect(page.locator('[data-queue-warning]')).toContainText('3 tickets');
    await page.click('[data-confirm]');
    await expect(page.locator('.success-box')).toBeVisible();
    await expect(page.locator('#waitlist-panel [data-leave]')).toHaveCount(0);
    await expect(page.locator('#waitlist-panel')).toContainText('Notify me');
    expect((await ctx.buyer.call('GET', '/api/me/notifications')).body.data.waiting).toEqual([]);
  } finally { await ctx.dispose(); }
});
