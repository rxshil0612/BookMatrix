import { $, html, icon, renderLayout } from '../core.js?v=2026112505';

const LINKS = [
  ['dashboard', 'layout-dashboard', '/admin/index.html', 'Dashboard'],
  ['events', 'calendar-days', '/admin/events.html', 'Events'],
  ['bookings', 'ticket', '/admin/bookings.html', 'Bookings'],
  ['users', 'users', '/admin/users.html', 'Users'],
  ['payments', 'credit-card', '/admin/payments.html', 'Payments'],
  ['inventory', 'armchair', '/admin/inventory.html', 'Inventory'],
  ['data', 'database', '/admin/data.html', 'Import & export'],
  ['lab', 'flask-conical', '/admin/java-lab.html', 'Java Lab'],
];

/** Renders the header + admin sidebar. The server already blocked non-admins (PageAccessInterceptor). */
export async function initAdmin(active) {
  const user = await renderLayout({ active: 'admin', requireLogin: true });
  if (user && user.role !== 'ADMIN') {
    location.replace('/?denied=admin');
    return new Promise(() => {});
  }
  $('#admin-side').innerHTML = html`
    <p class="eyebrow">Administration</p>
    <nav aria-label="Administration">${LINKS.map(([key, symbol, href, label]) => html`<a href="${href}" ${key === active ? html`aria-current="page"` : ''}>${icon(symbol)} ${label}</a>`)}</nav>`;
  const current = $('#admin-side [aria-current]');
  if (current && matchMedia('(max-width: 900px)').matches) {
    current.parentElement.scrollLeft = current.offsetLeft - 24;
  }
  return user;
}
