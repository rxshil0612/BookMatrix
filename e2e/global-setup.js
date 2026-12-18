const { request } = require('@playwright/test');
const { admin, apiSession, isoLocal, RUN } = require('./tests/helpers');

module.exports = async function globalSetup(config) {
  if (!admin.email || !admin.password) return;
  const baseURL = config.projects[0].use.baseURL;
  const session = await apiSession({ request }, baseURL, admin.email, admin.password);
  try {
    const result = await session.call('POST', '/api/admin/events', {
      title: 'E2E Featured Concert ' + RUN,
      description: 'Sample concert for the browser test catalogue.',
      categoryId: 1,
      venueName: 'City Hall',
      city: 'Pune',
      startsAt: isoLocal(4, 19),
      endsAt: isoLocal(4, 21),
      ticketPrice: 450,
      capacity: 80,
      featured: true,
      imageUrl: '/images/events/photos/monsoon-strings.jpg',
    });
    if (result.status !== 201) throw new Error('Browser fixture creation failed: ' + result.status);
  } finally {
    await session.dispose();
  }
};
