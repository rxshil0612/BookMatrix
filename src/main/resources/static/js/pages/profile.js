import { $, html, api, renderLayout, handleForm, showErrors, badge, formatDateTime, confirmDialog, toast, setSession,
  enhancePasswords, passwordChecklist, renderAvatar } from '../core.js?v=2026112505';

const user = await renderLayout({ active: 'profile', requireLogin: true });
enhancePasswords();
passwordChecklist($('#newPassword'), $('#confirmPassword'));

const photo = $('#photo');
const photoForm = $('#avatar-form');
const upload = $('#save-photo');
const remove = $('#remove-photo');
const photoStatus = $('#photo-status');
const avatar = { fullName: user.fullName, hasAvatar: user.hasAvatar };
let revision = '';

function showAccount() {
  $('#account-name').textContent = avatar.fullName;
  renderAvatar($('.account-avatar'), avatar, revision);
  renderAvatar($('.nav-user'), avatar, revision);
  upload.textContent = avatar.hasAvatar ? 'Replace photo' : 'Upload photo';
  remove.hidden = !avatar.hasAvatar;
}

function showDetails(data) {
  $('#account-info').innerHTML = html`
    <dt>Email</dt><dd>${data.email}</dd>
    <dt>Role</dt><dd>${badge(data.role, data.role === 'ADMIN' ? 'Administrator' : 'Member')}</dd>
    <dt>Status</dt><dd>${badge(data.status)}</dd>
    <dt>Member since</dt><dd>${formatDateTime(data.createdAt)}</dd>
    <dt>Last login</dt><dd>${formatDateTime(data.lastLoginAt)}</dd>`;
  $('#fullName').value = data.fullName;
  $('#phone').value = data.phone || '';
}

async function preparePhoto(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error('Choose a JPEG or PNG photo up to 10 MB.');
  if (!['image/jpeg', 'image/png'].includes(file.type)) throw new Error('Choose a JPEG or PNG photo.');
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('The photo could not be read. Choose a different file.');
  });
  try {
    const edge = Math.min(image.width, image.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 384;
    canvas.getContext('2d').drawImage(image, (image.width - edge) / 2, (image.height - edge) / 2, edge, edge,
      0, 0, canvas.width, canvas.height);
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new Error('The photo could not be prepared. Choose a different file.');
    return png;
  } finally {
    image.close();
  }
}

async function changePhoto(save) {
  photo.disabled = upload.disabled = remove.disabled = true;
  photoStatus.classList.remove('field-error');
  photoStatus.textContent = save ? 'Saving photo…' : 'Removing photo…';
  try {
    let result;
    if (save) {
      const body = new FormData();
      body.set('photo', await preparePhoto(photo.files[0]), 'avatar.png');
      result = await api('/api/me/avatar', { method: 'POST', form: body });
    } else {
      result = await api('/api/me/avatar', { method: 'DELETE' });
    }
    photoForm.reset();
    avatar.hasAvatar = save;
    revision = Date.now();
    showAccount();
    photoStatus.textContent = result.message;
  } catch (err) {
    photoStatus.classList.add('field-error');
    photoStatus.textContent = err.fields?.photo || err.message;
  } finally {
    photo.disabled = remove.disabled = false;
    upload.disabled = photo.files.length === 0;
  }
}

photo.addEventListener('change', () => {
  upload.disabled = photo.files.length === 0;
  photoStatus.textContent = '';
});
photoForm.addEventListener('submit', event => {
  event.preventDefault();
  if (photo.files.length && !photo.disabled) changePhoto(true);
});
remove.addEventListener('click', async () => {
  await changePhoto(false);
  if (remove.hidden) photo.focus();
});

handleForm($('#profile-form'), async values => {
  const res = await api('/api/me', { method: 'PATCH', body: { fullName: values.fullName, phone: values.phone } });
  toast(res.message);
  avatar.fullName = res.data.fullName;
  showAccount();
});

handleForm($('#password-form'), async (values, form) => {
  if (values.newPassword !== values.confirmPassword) {
    showErrors(form, { message: 'Passwords do not match.', fields: { confirmPassword: 'Passwords do not match.' } });
    return;
  }
  const res = await api('/api/me/password', { method: 'PUT', body: values });
  form.reset();
  toast(res.message);
});

handleForm($('#close-form'), async (values, form) => {
  const ok = await confirmDialog({
    title: 'Close your account?',
    body: 'You will be logged out. Upcoming bookings will be cancelled and refunded. If a ticket has been checked in, wait until that event ends to close your account. This cannot be undone.',
    confirmText: 'Close account', danger: true, requireText: 'DELETE',
  });
  if (!ok) return;
  const res = await api('/api/me', { method: 'DELETE', body: { password: values.password, confirmation: 'DELETE' } });
  setSession(null);
  toast(res.message, 'info');
  location.href = '/login.html?reason=closed';
});

showDetails(user);
showAccount();
