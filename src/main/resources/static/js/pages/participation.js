import { $, html, api, formatDateTime, icon, toast, withBusy, plural, errorState } from '../core.js?v=2026112505';

export async function renderWaiting(event, user, panel) {
  if (!['UPCOMING', 'SOLD_OUT'].includes(event.displayStatus)) {
    panel.replaceChildren();
    return;
  }
  if (!user) {
    if (event.displayStatus === 'SOLD_OUT') {
      const next = encodeURIComponent(location.pathname + location.search);
      panel.innerHTML = html`<a class="btn btn-secondary btn-block" href="/login.html?next=${next}">Log in to get notified</a>`;
    }
    return;
  }
  const min = event.availableTickets + 1;
  const max = event.maxGroupSize;
  let current;
  try {
    const { data } = await api('/api/me/notifications');
    current = data.waiting.find(w => w.eventId === event.id);
  } catch (err) {
    panel.innerHTML = errorState(err);
    $('[data-retry]', panel)?.addEventListener('click', () => renderWaiting(event, user, panel));
    return;
  }
  if (!panel.isConnected) return;
  if (current || !event.bookable) $('#booking-area').before(panel);
  if (current?.reference) {
    panel.innerHTML = html`<div class="alert alert-info"><strong>Tickets held for you</strong>
      <p class="small">${plural(current.quantity, 'ticket')} until ${formatDateTime(current.expiresAt)}.</p>
      <a class="btn btn-sm" href="/booking.html?ref=${current.reference}">View offer</a></div>`;
    return;
  }
  if (current) {
    panel.innerHTML = html`<div class="alert alert-info"><strong>You're on the waiting list</strong>
      <p class="small">We'll notify you when ${plural(current.quantity, 'ticket')} can be held for you.</p>
      <button class="btn btn-sm btn-secondary" type="button" data-leave>Leave waiting list</button></div>`;
    const button = $('[data-leave]', panel);
    button.addEventListener('click', () => withBusy(button, async () => {
      try {
        const res = await api('/api/me/waitlist/' + event.id, { method: 'DELETE' });
        toast(res.message);
        await renderWaiting(event, user, panel);
      } catch (err) {
        toast(err.message, 'error');
        await renderWaiting(event, user, panel);
      }
    }));
    return;
  }
  if (min > max) {
    panel.replaceChildren();
    return;
  }
  panel.innerHTML = html`<form class="waitlist-form">
    <p class="small muted">${event.displayStatus === 'SOLD_OUT' ? 'Get a notification when tickets become available.' : 'Need more tickets? Join the waiting list for your group.'}</p>
    <label for="wait-quantity" class="label">Tickets needed</label>
    <div class="row">
      <select id="wait-quantity" class="input">${Array.from({ length: max - min + 1 }, (_, i) => html`<option>${min + i}</option>`)}</select>
      <button class="btn btn-secondary" type="submit">Notify me</button>
    </div>
  </form>`;
  // Keep active offers and sold-out notifications above other booking actions.
  if (event.bookable) $('#booking-area').after(panel);
  $('form', panel).addEventListener('submit', ev => {
    ev.preventDefault();
    withBusy($('button', panel), async () => {
      try {
        const res = await api('/api/me/waitlist/' + event.id,
          { method: 'POST', body: { quantity: Number($('#wait-quantity', panel).value) } });
        toast(res.message);
        await renderWaiting(event, user, panel);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  });
}

export async function renderReviews(event, root) {
  if (event.displayStatus !== 'COMPLETED') return;
  try {
    const { data } = await api(`/api/events/${event.id}/reviews`);
    const mine = data.reviews.find(r => r.mine);
    root.hidden = false;
    root.innerHTML = html`<div class="spread"><h2>Reviews and ratings</h2>
      ${data.reviews.length ? html`<strong class="rating">★ ${data.average.toFixed(1)} <span class="small muted">/ 5 · ${plural(data.reviews.length, 'review')}</span></strong>` : ''}</div>
      ${data.reviews.length ? html`<ul class="review-list">${data.reviews.map(r => html`
        <li><div class="spread"><strong>${r.mine ? 'Your review' : r.author}</strong>
          <span class="rating" aria-label="${r.rating} out of 5 stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span></div>
          <p class="prose">${r.body}</p>
          <time class="small muted" datetime="${r.updatedAt}">${formatDateTime(r.updatedAt)}</time></li>`)}</ul>`
        : html`<p class="muted">No reviews yet.</p>`}
      ${data.eligible ? html`<form class="review-form">
        <h3>${mine ? 'Edit your review' : 'Write a review'}</h3>
        <fieldset class="review-stars">
          <legend class="label">Rating</legend>
          ${[1, 2, 3, 4, 5].map(n => html`<label>
            <input type="radio" class="visually-hidden" name="rating" value="${n}" aria-label="${plural(n, 'star')}"
              ${mine?.rating === n ? 'checked' : ''} required>
            ${icon('star', 29)}
          </label>`)}
        </fieldset>
        <label class="label" for="review-body">Your review</label>
        <textarea id="review-body" class="input" maxlength="1000" required rows="3">${mine?.body ?? ''}</textarea>
        <button class="btn" type="submit">Save review</button>
      </form>` : html`<p class="small muted">Reviews are open to guests who checked in at this event.</p>`}`;
    $('form', root)?.addEventListener('submit', ev => {
      ev.preventDefault();
      withBusy($('button[type="submit"]', root), async () => {
        try {
          const res = await api(`/api/me/reviews/${event.id}`, { method: 'PUT',
            body: { rating: Number($('[name="rating"]:checked', root).value), body: $('#review-body', root).value } });
          toast(res.message);
          await renderReviews(event, root);
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  } catch (err) {
    root.hidden = false;
    root.innerHTML = errorState(err);
    $('[data-retry]', root)?.addEventListener('click', () => renderReviews(event, root));
  }
}
