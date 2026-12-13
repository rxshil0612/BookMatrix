import { $, html, api, renderLayout, emptyState, errorState, toast, formatDateTime, updateNotificationCount, plural } from '../core.js?v=2026112505';

await renderLayout({ active: 'notifications', requireLogin: true });
const list = $('#notification-list');
const waiting = $('#waiting-list');
const readAll = $('#mark-all');
const more = $('#older');
let notices = [];
let cursor = null;
let busy = false;

async function load(append = false) {
  if (busy) return;
  busy = true;
  try {
    const { data } = await api('/api/me/notifications' + (append ? '?before=' + cursor : ''));
    notices = append ? notices.concat(data.notices) : data.notices;
    cursor = data.notices.at(-1)?.id;
    more.hidden = data.notices.length < 30;
    updateNotificationCount(data.unread);
    readAll.disabled = data.unread === 0;
    list.innerHTML = notices.length ? html`${notices.map(n => html`
      <li class="notice ${n.read ? '' : 'unread'}">
        <div><p class="small muted">${formatDateTime(n.createdAt)}${n.read ? '' : ' · Unread'}</p>
        <a href="${n.link}" data-open-notice="${n.id}" data-unread="${!n.read}"><strong>${n.title}</strong></a>
        <p>${n.message}</p></div>
        ${n.read ? '' : html`<button class="btn btn-secondary btn-sm" data-read="${n.id}">Mark as read</button>`}
      </li>`)}` : html`<li>${emptyState('No notifications yet', 'Booking updates and ticket offers will appear here.')}</li>`;
    waiting.hidden = !data.waiting.length;
    $('[data-waiting-items]').innerHTML = html`${data.waiting.map(w => html`
      <li class="notice"><div><strong>${w.title}</strong>
        <p class="small muted">${plural(w.quantity, 'ticket')} · ${w.reference ? 'Offer ends ' + formatDateTime(w.expiresAt) : 'Waiting for tickets'}</p></div>
        ${w.reference ? html`<a class="btn btn-accent btn-sm" href="/booking.html?ref=${w.reference}">View offer</a>`
          : html`<a class="btn btn-secondary btn-sm" href="/event.html?id=${w.eventId}">View event</a>
                 <button class="btn btn-secondary btn-sm" data-leave="${w.eventId}">Leave</button>`}</li>`)}`;
  } catch (err) {
    if (!notices.length) list.innerHTML = html`<li>${errorState(err)}</li>`;
    else toast(err.message, 'error');
  } finally {
    busy = false;
  }
}

async function mark(id) {
  await api('/api/me/notifications/read' + (id ? '?id=' + id : ''), { method: 'POST' });
}

list.addEventListener('click', async ev => {
  const markButton = ev.target.closest('[data-read]');
  const link = ev.target.closest('[data-unread="true"]');
  if (ev.target.closest('[data-retry]')) return load();
  if (link && (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey)) return;
  if (!markButton && !link) return;
  if (link) ev.preventDefault();
  if (markButton) markButton.disabled = true;
  try {
    await mark(markButton?.dataset.read ?? link.dataset.openNotice);
    if (link) location.assign(link.href);
    else {
      markButton.closest('.notice').classList.remove('unread');
      markButton.remove();
      await load();
    }
  } catch (err) {
    if (markButton) markButton.disabled = false;
    if (link) location.assign(link.href);
    else toast(err.message, 'error');
  }
});
waiting.addEventListener('click', async ev => {
  const button = ev.target.closest('[data-leave]');
  if (!button) return;
  button.disabled = true;
  try {
    await api('/api/me/waitlist/' + button.dataset.leave, { method: 'DELETE' });
    await load();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    button.disabled = false;
  }
});
readAll.addEventListener('click', async () => {
  readAll.disabled = true;
  try { await mark(); await load(); }
  catch (err) { readAll.disabled = false; toast(err.message, 'error'); }
});
more.addEventListener('click', () => load(true));
function refreshIfIdle() {
  if (document.hidden || notices.length > 30 || list.contains(document.activeElement)
    || waiting.contains(document.activeElement)) return;
  load();
}
document.addEventListener('visibilitychange', refreshIfIdle);
setInterval(refreshIfIdle, 15000);
load();
