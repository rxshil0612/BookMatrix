import { $, html, api, toast, errorState } from '../core.js?v=2026112505';
import { initAdmin } from './shell.js?v=2026112505';

await initAdmin('lab');

let demos = [];
let selectedName = null;
let busy = false;
let lastOutput = '';

function renderList() {
  const query = $('#demo-search').value.trim().toLowerCase();
  const matching = demos.filter(d => `${d.title} ${d.name} ${d.topics}`.toLowerCase().includes(query));
  $('#demo-count').textContent = `${matching.length} of ${demos.length} demonstrations`;
  $('#demo-list').innerHTML = matching.length ? html`${matching.map(d => html`
    <button type="button" data-demo="${d.name}" aria-pressed="${d.name === selectedName}" ${busy ? 'disabled' : ''}>
      <strong>${d.title}</strong><small>${d.topics}</small>
    </button>`)}` : html`<p class="small muted">No concepts match this search.</p>`;
}

async function run(demo) {
  if (busy) return;
  busy = true;
  selectedName = demo.name;
  lastOutput = '';
  $('#copy-demo').disabled = true;
  $('#demo-title').textContent = demo.title;
  $('#demo-topics').textContent = demo.topics;
  $('#demo-meta').textContent = 'Running…';
  $('#console').textContent = `$ mvn -q exec:java -Dexec.args="${demo.name}"\n\n`;
  renderList();
  try {
    const { data } = await api(`/api/admin/demos/${demo.name}/run`, { method: 'POST', timeout: 45000 });
    lastOutput = `Topics: ${demo.topics}\n${data.output}`;
    $('#console').textContent += lastOutput;
    $('#demo-meta').textContent = `${data.success ? 'Finished' : 'Failed'} in ${data.millis} ms`;
    $('#copy-demo').disabled = false;
  } catch (err) {
    $('#demo-meta').textContent = 'Failed';
    $('#console').textContent += err.message;
    toast(err.message, 'error');
  } finally {
    busy = false;
    renderList();
  }
}

$('#demo-search').addEventListener('input', renderList);
$('#demo-list').addEventListener('click', event => {
  const button = event.target.closest('[data-demo]');
  const demo = demos.find(d => d.name === button?.dataset.demo);
  if (demo) run(demo);
});
$('#copy-demo').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(lastOutput);
    toast('Demo output copied.');
  } catch {
    toast('Could not copy the output. Select it from the panel instead.', 'error');
  }
});

try {
  const { data } = await api('/api/admin/demos');
  demos = data;
  renderList();
} catch (err) {
  $('#demo-list').innerHTML = errorState(err);
  $('#demo-count').textContent = 'Could not load demonstrations.';
}
