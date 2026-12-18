import { $, html, api, formatDateTime, errorState } from '../core.js?v=2026112505';
import { initAdmin } from './shell.js?v=2026112505';

await initAdmin('activity');

async function loadActivity() {
  try {
    const { data } = await api('/api/admin/activity?limit=40');
    $('#activity').innerHTML = data.length ? html`<div class="table-wrap"><table class="table">
      <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Details</th></tr></thead>
      <tbody>${data.map(a => html`<tr><td class="small" style="white-space:nowrap">${formatDateTime(a.createdAt)}</td><td class="small">${a.actorName || 'system'}</td>
        <td><span class="mono" style="font-size:11px">${a.action}</span></td><td class="small">${a.details || ''}</td></tr>`)}</tbody></table></div>`
      : html`<p class="muted small">No activity yet.</p>`;
  } catch (err) {
    $('#activity').innerHTML = errorState(err);
  }
}

loadActivity();
