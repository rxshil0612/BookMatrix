import { $, html, api, renderLayout, eventRow, wireImages, errorState, emptyState } from '../core.js?v=2026112505';

await renderLayout({ active: 'wishlist', requireLogin: true });
const list = $('#saved-events');

async function load() {
  try {
    const { data } = await api('/api/me/wishlist');
    list.innerHTML = data.length
      ? html`<div class="event-list">${data.map(event => eventRow(event, true))}</div>`
      : emptyState('No saved events yet', 'Use the heart on an event to save it here.', html`<a class="btn" href="/events.html">Browse events</a>`);
    wireImages(list);
  } catch (err) {
    list.innerHTML = errorState(err);
    $('[data-retry]', list)?.addEventListener('click', load);
  }
}
document.addEventListener('wishlist-change', load);
load();
