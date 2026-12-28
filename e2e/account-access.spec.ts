import { expect, test } from '@playwright/test';

test('anonymous visitors are redirected from the feed to account access', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/account(?:\?.*)?$/);
  await expect(page.getByRole('heading', { name: /your world, your people/i })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log in to UCENO' })).toBeVisible();
});

test('login form exposes labelled fields and a working password visibility control', async ({ page }) => {
  await page.goto('/account');
  await page.getByRole('button', { name: 'Log in to UCENO' }).click();

  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
  const identifier = page.getByLabel('Email or phone number');
  const password = page.locator('input[autocomplete="current-password"]');
  await expect(identifier).toBeVisible();
  await expect(password).toHaveAttribute('type', 'password');

  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(password).toHaveAttribute('type', 'password');
});

test('registration form exposes the required identity and credential constraints', async ({ page }) => {
  await page.goto('/account');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('heading', { name: 'Create your account.' })).toBeVisible();
  await expect(page.getByLabel('Display name')).toHaveAttribute('required', '');
  await expect(page.getByLabel('Username')).toHaveAttribute('pattern', '[A-Za-z0-9_]+');
  await expect(page.locator('input[autocomplete="new-password"]')).toHaveAttribute('minlength', '10');
});
