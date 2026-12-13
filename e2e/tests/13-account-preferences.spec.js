const { test, expect } = require('@playwright/test');
const { login, logout, registerViaApi, uniqueEmail, watchConsole } = require('./helpers');

async function choosePhoto(page, color, format) {
  const dataUrl = await page.evaluate(({ color, format }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 200;
    const context = canvas.getContext('2d');
    context.fillStyle = color;
    context.fillRect(0, 0, 256, 200);
    return canvas.toDataURL(format);
  }, { color, format });
  await page.getByLabel('Choose a photo').setInputFiles({
    name: format === 'image/png' ? 'profile.png' : 'profile.jpg',
    mimeType: format,
    buffer: Buffer.from(dataUrl.split(',')[1], 'base64'),
  });
}

test('private profile photo and optional notification preferences persist across sign-ins', async ({ page, playwright, baseURL }) => {
  const errors = watchConsole(page);
  const email = uniqueEmail('profile-photo');
  const password = 'Profile12345';
  await registerViaApi(playwright, baseURL, email, password, 'Profile Person');
  await login(page, email, password);

  const avatar = page.getByRole('link', { name: 'Open your profile', exact: true });
  const photo = avatar.locator('img');
  await expect(avatar).toHaveText('PP');
  await avatar.click();
  await choosePhoto(page, '#ff8400', 'image/jpeg');
  await page.getByRole('button', { name: 'Upload photo' }).click();
  await expect(page.getByText('Profile photo saved.', { exact: true })).toBeVisible();
  await expect(photo).toBeVisible();
  await expect(page.locator('.account-avatar img')).toBeVisible();
  const firstSource = await photo.getAttribute('src');

  await choosePhoto(page, '#264bff', 'image/png');
  await page.getByRole('button', { name: 'Replace photo' }).click();
  await expect(photo).toBeVisible();
  await expect(photo).not.toHaveAttribute('src', firstSource);

  await page.getByRole('link', { name: 'Notifications', exact: true }).click();
  await expect(photo).toBeVisible();
  await page.getByRole('link', { name: 'Notification settings' }).click();
  const reminders = page.getByRole('switch', { name: 'Event reminders' });
  const alerts = page.getByRole('switch', { name: 'Low-ticket alerts' });
  await expect(reminders).toBeChecked();
  await expect(alerts).toBeChecked();
  await reminders.uncheck();
  await alerts.uncheck();
  await page.getByRole('button', { name: 'Save notification preferences' }).click();
  await expect(page.getByText('Notification preferences saved.', { exact: true })).toBeVisible();
  await logout(page);

  await page.goto('/settings.html');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await expect(reminders).toBeHidden();
  await login(page, email, password);
  await page.goto('/settings.html');
  await expect(reminders).toBeEnabled();
  await expect(reminders).not.toBeChecked();
  await expect(alerts).not.toBeChecked();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: /Change profile photo/ }).click();
  await expect(page.locator('.account-avatar img')).toBeVisible();
  await page.getByRole('button', { name: 'Remove photo' }).click();
  await expect(page.getByText('Profile photo removed.', { exact: true })).toBeVisible();
  await expect(page.locator('.account-avatar')).toHaveText('PP');
  await page.reload();
  await expect(page.locator('.account-avatar')).toHaveText('PP');
  expect(errors, errors.join('\n')).toEqual([]);
});
