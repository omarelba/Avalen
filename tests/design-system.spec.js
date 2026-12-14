import { test, expect } from '@playwright/test';

// UX overhaul Phase 2: the Haptics setting and the shared rows on the settings screens.
const nav = (page, name) => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true });
async function demo(page, { iPhone = false } = {}) {
  if (iPhone) await page.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' }; });
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await expect(nav(page, 'Home')).toBeVisible();
}

test('in the iPhone app, Haptics is on by default and switching it off is remembered on the device', async ({ page }) => {
  await demo(page, { iPhone: true });
  await page.goto('/#/client/you');
  const haptics = page.getByRole('switch', { name: /Haptics/ });
  await expect(haptics).toBeChecked();
  await haptics.click();
  await expect(haptics).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('avalen.haptics'))).toBe('off');
  await page.reload();
  await expect(page.getByRole('switch', { name: /Haptics/ })).not.toBeChecked();
  await expect(page.getByRole('switch', { name: /Reduce motion/ })).toBeVisible();
});

test('a browser has no haptics, so it shows no Haptics setting; Reduce motion still works for coaches', async ({ page }) => {
  await demo(page);
  await page.getByLabel('Workspace role').selectOption('coach');
  await page.goto('/#/coach/more');
  await expect(page.getByRole('switch', { name: /Haptics/ })).toHaveCount(0);
  const motion = page.getByRole('switch', { name: /Reduce motion/ });
  await motion.click();
  await expect(motion).toBeChecked();
  await expect(page.getByRole('button', { name: /Replay walkthrough/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Help & support/ })).toHaveAttribute('href', '/support.html');
});
