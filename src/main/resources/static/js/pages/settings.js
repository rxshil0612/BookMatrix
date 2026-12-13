import { $, api, confirmDialog, plural, renderLayout } from '../core.js?v=2026112505';

const preferences = window.bookMatrixPreferences;
const form = $('#preferences');
const { theme, clock, reducedMotion, city, tickets } = form.elements;
const status = $('#save-status');
const retry = $('#retry-cities');
const cityNote = $('#city-note');
const notificationForm = $('#notification-preferences');
const notificationFields = $('fieldset', notificationForm);
const notificationStatus = $('#notification-save-status');
const retryNotifications = $('#retry-notification-preferences');
const { eventReminders, lowStockAlerts } = notificationForm.elements;
const notificationPath = '/api/me/notification-preferences';
let cities = [];

for (let count = 1; count <= 10; count++) {
  tickets.add(new Option(plural(count, 'ticket'), String(count)));
}

function showCity() {
  const preferred = preferences.current.city;
  city.replaceChildren(new Option('Any city', ''));
  for (const name of cities) city.add(new Option(name, name));
  const unavailable = preferred && !cities.includes(preferred);
  if (unavailable) city.add(new Option(preferred, preferred));
  city.value = preferred;
  if (!city.disabled) {
    cityNote.textContent = unavailable ? 'No upcoming events here. Home will use any city.' : '';
  }
}

function showPreferences() {
  const saved = preferences.current;
  theme.value = saved.theme;
  reducedMotion.checked = saved.reducedMotion;
  clock.value = saved.clock;
  tickets.value = saved.tickets;
  showCity();
}

async function loadCities() {
  city.disabled = true;
  retry.hidden = true;
  cityNote.textContent = 'Loading cities…';
  try {
    const { data } = await api('/api/home');
    cities = data.cities;
    city.disabled = false;
    showCity();
  } catch {
    cityNote.textContent = 'Cities are unavailable right now.';
    retry.hidden = false;
  }
}

function save(changes) {
  try {
    preferences.save(changes);
    status.classList.remove('field-error');
    status.textContent = changes ? 'Saved in this browser.' : 'Default settings restored.';
    if (!changes) showPreferences();
    else if (changes.city !== undefined) showCity();
  } catch {
    showPreferences();
    status.classList.add('field-error');
    status.textContent = 'Unable to save. Allow site storage in your browser and try again.';
  }
}

form.addEventListener('change', ({ target }) => {
  const value = target.type === 'checkbox' ? target.checked : target.value;
  save({ [target.name]: value });
});
$('#reset-settings').addEventListener('click', async () => {
  const confirmed = await confirmDialog({
    title: 'Reset settings?',
    body: 'Restore the light theme, standard motion and 12-hour time, and clear your search defaults in this browser. Your account notification preferences will stay as saved.',
    confirmText: 'Reset settings'
  });
  if (confirmed) save(null);
});
retry.addEventListener('click', loadCities);
window.addEventListener('preferenceschange', showPreferences);
showPreferences();
loadCities();
const user = await renderLayout({ active: 'settings' });
$('#account-links').hidden = !user;

async function loadNotificationPreferences() {
  notificationFields.disabled = true;
  retryNotifications.hidden = true;
  notificationStatus.classList.remove('field-error');
  notificationStatus.textContent = 'Loading notification preferences…';
  try {
    const { data } = await api(notificationPath);
    eventReminders.checked = data.eventReminders;
    lowStockAlerts.checked = data.lowStockAlerts;
    notificationStatus.textContent = '';
    notificationFields.disabled = false;
  } catch (err) {
    notificationStatus.classList.add('field-error');
    notificationStatus.textContent = err.message;
    retryNotifications.hidden = false;
  }
}

if (user) {
  const notificationSection = $('#notification-settings');
  notificationSection.hidden = false;
  if (location.hash === '#notification-settings') notificationSection.scrollIntoView();
  retryNotifications.addEventListener('click', loadNotificationPreferences);
  notificationForm.addEventListener('submit', async event => {
    event.preventDefault();
    const body = { eventReminders: eventReminders.checked, lowStockAlerts: lowStockAlerts.checked };
    notificationFields.disabled = true;
    notificationStatus.classList.remove('field-error');
    notificationStatus.textContent = 'Saving notification preferences…';
    try {
      const result = await api(notificationPath, { method: 'PUT', body });
      notificationStatus.textContent = result.message;
    } catch (err) {
      notificationStatus.classList.add('field-error');
      notificationStatus.textContent = err.message;
    } finally {
      notificationFields.disabled = false;
    }
  });
  loadNotificationPreferences();
}
