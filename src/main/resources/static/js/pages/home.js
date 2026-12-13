import { $, $$, html, api, renderLayout, eventRow, poster, wireImages, formatDate, formatTime, formatPrice,
  emptyState, errorState, skeletonRows, toast, param, icon } from '../core.js?v=2026112505';

const user = await renderLayout({ active: 'home' });
$('#home-group').value = window.bookMatrixPreferences.current.tickets;
if (param('loggedout')) toast('You have been logged out.', 'info');
$('#cta').hidden = !!user;

const categories = new Map([
  ['Music', 'music-2'], ['Comedy', 'mic-vocal'], ['Sports', 'trophy'], ['Theatre', 'drama'],
  ['Festival', 'party-popper'], ['Workshop', 'palette'], ['Exhibition', 'image'], ['Conference', 'presentation'],
]);

const spotlight = $('#featured-section');
const controls = $('.slide-controls');
let slides = [];
let active = 0;

function showSlide(index) {
  if (!slides.length) return;
  active = (index + slides.length) % slides.length;
  const e = slides[active];
  const featured = $('#featured');
  const long = e.title.length > 32;
  featured.innerHTML = html`
    <div class="spotlight-art" aria-hidden="true">${poster(e)}</div>
    <div class="spotlight-content">
      <p class="spotlight-label">${icon('sparkles', 16)} ${e.featured ? 'Featured' : 'Coming up'} <span>·</span> ${e.categoryName}</p>
      <h2 class="${long ? 'long-title' : ''}">${e.title}</h2>
      <div class="spotlight-info">
        <span>${icon('calendar-days')} ${formatDate(e.startsAt, { weekday: 'short', day: 'numeric', month: 'short' })} · ${formatTime(e.startsAt)}</span>
        <span>${icon('map-pin')} ${e.venueName}, ${e.city}</span>
      </div>
      <div class="spotlight-actions">
        <a class="btn" href="/event.html?id=${e.id}">${icon('ticket', 20)}${e.bookable ? 'Book tickets' : 'View event'}</a>
        <span>${e.bookable ? formatPrice(e.ticketPrice) : e.displayStatusLabel}</span>
      </div>
    </div>`;
  const img = $('img', featured);
  if (img) { img.loading = 'eager'; img.fetchPriority = 'high'; }
  wireImages(featured);
  $('#slide-index').innerHTML = html`<b>${String(active + 1).padStart(2, '0')}</b> / ${String(slides.length).padStart(2, '0')}`;
}

$$('[data-slide]').forEach(btn => {
  const step = Number(btn.dataset.slide);
  btn.innerHTML = icon(step === 1 ? 'arrow-right' : 'arrow-left', 20);
  btn.addEventListener('click', () => showSlide(active + step));
});
spotlight.addEventListener('keydown', ev => {
  if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
    ev.preventDefault();
    const step = ev.key === 'ArrowLeft' ? -1 : 1;
    showSlide(active + step);
    if (!ev.target.isConnected) $('.spotlight-actions a').focus({ preventScroll: true });
  }
});
let start;
spotlight.addEventListener('touchstart', ev => { start = ev.touches.length === 1 ? ev.touches[0] : null; }, { passive: true });
spotlight.addEventListener('touchend', ev => {
  if (!start) return;
  const dx = ev.changedTouches[0].clientX - start.clientX;
  const dy = ev.changedTouches[0].clientY - start.clientY;
  if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) showSlide(active + (dx < 0 ? 1 : -1));
  start = null;
}, { passive: true });

async function load() {
  $('#upcoming').innerHTML = skeletonRows(4);
  try {
    const { data } = await api('/api/home');
    $('#home-city').innerHTML = html`<option value="">Any city</option>${data.cities.map(c => html`<option>${c}</option>`)}`;
    const { city } = window.bookMatrixPreferences.current;
    if (data.cities.includes(city)) $('#home-city').value = city;
    const order = [...categories.keys()];
    const rank = name => categories.has(name) ? order.indexOf(name) : order.length;
    const sorted = data.categories.sort((a, b) => rank(a.name) - rank(b.name));
    $('#home-categories').innerHTML = html`${sorted.map(c => html`
      <a class="chip" href="/events.html?category=${c.id}">
        ${icon(categories.get(c.name) || 'tag', 18)}${c.name}
      </a>`)}`;
    slides = data.featured.length ? data.featured : data.upcoming.slice(0, 3);
    controls.hidden = slides.length <= 1;
    spotlight.hidden = !slides.length;
    showSlide(0);
    $('#upcoming').innerHTML = data.upcoming.length
      ? html`<div class="event-list">${data.upcoming.map(e => eventRow(e))}</div>`
      : emptyState('No upcoming events yet',
          'Check back soon for new events.',
          user?.role === 'ADMIN' ? html`<a class="btn" href="/admin/event-form.html">Add an event</a>` : '');
    wireImages($('#upcoming'));
  } catch (err) {
    spotlight.hidden = true;
    $('#upcoming').innerHTML = errorState(err);
    $('[data-retry]')?.addEventListener('click', load);
  }
}

load();
