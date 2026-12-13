import { $, html, api, param, formatDateTime, errorState, withBusy } from '../core.js?v=2026112505';
import { initAdmin } from './shell.js?v=2026112505';

await initAdmin('events');
const eventId = Number(param('id'));
const root = $('#check-in');
const canvas = document.createElement('canvas');
const context = canvas.getContext('2d', { willReadFrequently: true });
let stream = null;
let frame = null;
let cameraAttempt = 0;
let verifiedToken = null;

function decode(source, width, height) {
  const scale = Math.min(1, 1400 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  return window.jsQR(image.data, image.width, image.height)?.data;
}

async function load() {
  try {
    if (!Number.isSafeInteger(eventId) || eventId < 1) throw new Error('Choose an event to check in tickets.');
    const { data } = await api(`/api/admin/events/${eventId}`);
    root.innerHTML = html`<div class="page-head"><p class="eyebrow"><a href="/admin/event.html?id=${eventId}">${data.title}</a></p><h1>Ticket check-in</h1></div>
      <div class="check-in-grid">
        <section class="card stack">
          <h2>Scan or enter a ticket</h2>
          <div class="row">
            <button type="button" class="btn btn-secondary" id="camera-toggle">Open camera</button>
            <label class="btn btn-secondary upload-label">Upload QR image
              <input type="file" id="qr-image" accept="image/*" class="visually-hidden"></label>
          </div>
          <video id="scan-video" playsinline muted hidden aria-label="Camera preview"></video>
          <form id="verify-form" class="stack">
            <div><label class="label" for="ticket-code">Ticket code</label>
            <input id="ticket-code" class="input mono" maxlength="80" required autocomplete="off" spellcheck="false"></div>
            <button class="btn" type="submit">Verify ticket</button>
          </form>
        </section>
        <section class="card" id="ticket-result" aria-live="polite"><h2>Verification result</h2>
          <p class="muted">Scan a QR code or enter the code printed on the ticket.</p></section>
      </div>`;
    $('#verify-form').addEventListener('submit', ev => {
      ev.preventDefault();
      stopCamera();
      verify();
    });
    $('#ticket-code').addEventListener('input', () => {
      if (verifiedToken !== null) {
        verifiedToken = null;
        $('#ticket-result').textContent = 'Verify the new ticket code to continue.';
      }
    });
    $('#camera-toggle').addEventListener('click', () => stream ? stopCamera() : startCamera());
    $('#qr-image').addEventListener('change', upload);
  } catch (err) {
    root.innerHTML = errorState(err);
    $('[data-retry]', root)?.addEventListener('click', load);
  }
}

function stopCamera() {
  cameraAttempt++;
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  const video = $('#scan-video');
  if (!video) return;
  video.srcObject = null;
  video.hidden = true;
  $('#camera-toggle').textContent = 'Open camera';
  $('#camera-toggle').disabled = false;
}

async function startCamera() {
  const attempt = ++cameraAttempt;
  const button = $('#camera-toggle');
  verifiedToken = null;
  $('#ticket-result').textContent = 'Starting camera…';
  button.disabled = true;
  try {
    const camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    if (attempt !== cameraAttempt) {
      camera.getTracks().forEach(track => track.stop());
      return;
    }
    stream = camera;
    const video = $('#scan-video');
    video.hidden = false;
    video.srcObject = stream;
    await video.play();
    if (attempt !== cameraAttempt) return;
    button.textContent = 'Close camera';
    button.disabled = false;
    $('#ticket-result').textContent = 'Hold the QR code inside the camera view.';
    let last = 0;
    const scan = time => {
      if (video.videoWidth && time - last > 180) {
        last = time;
        try {
          const token = decode(video, video.videoWidth, video.videoHeight);
          if (token) {
            stopCamera();
            $('#ticket-code').value = token;
            verify();
            return;
          }
        } catch {
          stopCamera();
          $('#ticket-result').textContent = 'Unable to scan. Upload a QR image or enter the ticket code.';
          return;
        }
      }
      frame = requestAnimationFrame(scan);
    };
    frame = requestAnimationFrame(scan);
  } catch {
    if (attempt !== cameraAttempt) return;
    stopCamera();
    $('#ticket-result').textContent = 'Camera unavailable. Upload a QR image or enter the ticket code.';
  }
}

async function upload(ev) {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  stopCamera();
  verifiedToken = null;
  $('#ticket-result').textContent = 'Reading QR image…';
  try {
    const image = await createImageBitmap(file);
    let token;
    try { token = decode(image, image.width, image.height); }
    finally { image.close(); }
    if (!token) throw new Error('No QR code found. Try a clear image or enter the ticket code.');
    $('#ticket-code').value = token;
    await verify();
  } catch (err) {
    $('#ticket-result').textContent = err.message;
  }
}

async function verify() {
  const token = $('#ticket-code').value.trim();
  verifiedToken = null;
  const button = $('#verify-form button');
  const result = $('#ticket-result');
  return withBusy(button, async () => {
    result.textContent = 'Verifying ticket…';
    try {
      const { data } = await api(`/api/admin/events/${eventId}/verify`, { method: 'POST', body: { token } });
      if ($('#ticket-code').value.trim() !== token) return;
      verifiedToken = token;
      showResult(data);
    } catch (err) {
      result.innerHTML = html`<div class="alert alert-error" role="alert">${err.message}</div>`;
    }
  });
}

function showResult(data, admitted = false) {
  const result = $('#ticket-result');
  result.innerHTML = html`<h2>${admitted ? 'Checked in' : data.checkedAt ? 'Already checked in' : 'Valid ticket'}</h2>
    <p><strong>${data.title}</strong><br>Ticket ${data.number} · ${data.seat}<br><span class="mono">${data.reference}</span></p>
    ${data.checkedAt ? html`<p class="small muted">${formatDateTime(data.checkedAt)}</p>`
      : data.open ? html`<button class="btn btn-accent" type="button" data-admit>Check in guest</button>`
        : html`<p class="small muted">Check-in opens ${formatDateTime(data.opensAt)}.</p>`}`;
  $('[data-admit]', result)?.addEventListener('click', ev => {
    withBusy(ev.currentTarget, async () => {
      const token = verifiedToken;
      if (!token) return;
      try {
        const res = await api(`/api/admin/events/${eventId}/check-in`, { method: 'POST', body: { token } });
        if (verifiedToken === token) showResult(res.data, true);
      } catch (err) {
        if (verifiedToken === token) result.innerHTML = html`<div class="alert alert-error" role="alert">${err.message}</div>`;
      }
    });
  });
}

addEventListener('pagehide', stopCamera);
load();
