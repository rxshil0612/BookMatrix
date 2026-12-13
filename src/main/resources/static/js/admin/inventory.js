import {
  $, html, api, qs, formatDateTime, formatMoney, badge, errorState, plural, renderPagination, skeletonRows,
} from '../core.js?v=2026112505';
import { initAdmin } from './shell.js?v=2026112505';

await initAdmin('inventory');

async function load() {
  $('#table').innerHTML = skeletonRows(4);
  try {
    const { data } = await api(`/api/admin/inventory${qs({ includeArchived: $('#include-archived').checked })}`);
    const totals = { cap: 0, sold: 0, held: 0, free: 0, bad: 0 };
    for (const row of data) {
      totals.cap += row.capacity;
      totals.sold += row.confirmedTickets;
      totals.held += row.heldTickets;
      totals.free += row.available;
      if (!row.consistent) totals.bad++;
    }
    $('#summary').innerHTML = html`<div class="metrics">
      <div class="metric"><div class="label">Events</div><div class="value">${data.length}</div></div>
      <div class="metric"><div class="label">Total capacity</div><div class="value">${totals.cap.toLocaleString('en-IN')}</div></div>
      <div class="metric"><div class="label">Sold</div><div class="value">${totals.sold.toLocaleString('en-IN')}</div></div>
      <div class="metric"><div class="label">Held</div><div class="value">${totals.held.toLocaleString('en-IN')}</div></div>
      <div class="metric"><div class="label">Unallocated</div><div class="value">${totals.free.toLocaleString('en-IN')}</div></div>
      <div class="metric ${totals.bad ? 'emph' : ''}"><div class="label">Consistency</div><div class="value">${totals.bad ? `${totals.bad} issue(s)` : 'All OK'}</div></div></div>`;
    $('#table').innerHTML = html`<div class="table-wrap"><table class="table">
      <thead><tr><th>Event</th><th>Starts</th><th class="num">Capacity</th><th class="num">Sold + held</th><th class="num">Confirmed / held</th><th class="num">Seats taken</th><th class="num">Unallocated</th><th class="num">Revenue</th><th>Check</th></tr></thead>
      <tbody>${data.length ? data.map(r => html`<tr>
        <td><a href="/admin/event.html?id=${r.eventId}">${r.title}</a><div class="small muted">${r.city}${r.archived ? ' · archived' : ''}${r.status === 'CANCELLED' ? ' · cancelled' : ''}</div></td>
        <td class="small">${formatDateTime(r.startsAt)}</td>
        <td class="num">${r.capacity}</td><td class="num">${r.ticketsSold} <span class="muted small">(${r.percentSold}%)</span></td>
        <td class="num">${r.confirmedTickets} / ${r.heldTickets}</td><td class="num">${r.seatsTaken ?? '—'}</td><td class="num">${r.available}</td><td class="num">${formatMoney(r.revenue)}</td>
        <td>${r.consistent ? badge('ACTIVE', 'Match') : badge('CANCELLED', 'Mismatch')}</td></tr>`)
        : html`<tr><td colspan="9" class="table-empty">No events yet.</td></tr>`}</tbody></table></div>`;
  } catch (err) {
    $('#table').innerHTML = errorState(err);
    $('[data-retry]', $('#table'))?.addEventListener('click', load);
  }
}

const overdue = $('#overdue-holds');
const overduePagination = $('#overdue-pagination');
const refreshHolds = $('#refresh-holds');

async function loadOverdueHolds(page = 1) {
  refreshHolds.disabled = true;
  overduePagination.hidden = true;
  overdue.innerHTML = skeletonRows(2);
  try {
    const { data } = await api(`/api/admin/bookings/overdue-holds${qs({ page, size: 12 })}`);
    if (page > data.totalPages) {
      await loadOverdueHolds(data.totalPages);
      return;
    }
    overdue.innerHTML = data.items.length ? html`<div class="table-wrap"><table class="table overdue-table">
      <thead><tr><th>Booking and event</th><th>Tickets held</th><th>Payment deadline</th></tr></thead>
      <tbody>${data.items.map(hold => html`<tr>
        <td><a class="mono" href="/admin/booking.html?ref=${hold.reference}">${hold.reference}</a>
          <div class="small"><a href="/admin/event.html?id=${hold.eventId}">${hold.eventTitle}</a></div></td>
        <td>${plural(hold.quantity, 'ticket')}<div class="small muted">${hold.seatLabels ?? 'General admission'}</div></td>
        <td class="small">${formatDateTime(hold.holdExpiresAt)}</td>
      </tr>`)}</tbody></table></div>` : '<p class="muted">No overdue holds.</p>';
    renderPagination(overduePagination, data, loadOverdueHolds);
    overduePagination.hidden = data.totalPages <= 1;
  } catch (err) {
    overdue.innerHTML = errorState(err);
    $('[data-retry]', overdue)?.addEventListener('click', () => loadOverdueHolds(page));
  } finally {
    refreshHolds.disabled = false;
  }
}

$('#include-archived').addEventListener('change', load);
refreshHolds.addEventListener('click', () => loadOverdueHolds());
load();
loadOverdueHolds();
