import { test, expect } from '@playwright/test';
// Phase 6: no screen shows a broken image, and a failed photo falls back quietly.
const nav = (page) => page.getByRole('navigation', { name: 'Main navigation' });
async function demo(page) { await page.goto('/'); await page.getByRole('button', { name: 'Explore demo' }).click(); await expect(page.getByRole('heading', { name: /Make it count,/ })).toBeVisible(); }
// Every image the browser has finished with must have pixels; lazy ones not yet requested are skipped.
const broken = (page) => page.evaluate(async () => {
  await Promise.all([...document.images].filter((i) => !i.complete && i.loading !== 'lazy').map((i) => new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 4000); })));
  return [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src'));
});
async function visitAll(page) {
  const found = [];
  const count = await nav(page).getByRole('button').count();
  for (let i = 0; i < count; i++) {
    const button = nav(page).getByRole('button').nth(i);
    const label = (await button.textContent()).trim();
    await button.click();
    await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
    // The client's Chat opens full screen over the navigation.
    if (await page.locator('.chat-screen').isVisible()) { found.push(...(await broken(page)).map((src) => `${label}: ${src}`)); await page.locator('.chat-back').click(); continue; }
    await page.waitForLoadState('networkidle');
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
    found.push(...(await broken(page)).map((src) => `${label}: ${src}`));
  }
  return found;
}

test('client and coach screens show no broken images', async ({ page }) => {
  await demo(page);
  expect(await visitAll(page)).toEqual([]);
  await page.locator('.role-select select').selectOption('coach');
  await expect(nav(page).getByRole('button', { name: 'Clients', exact: true })).toBeVisible();
  expect(await visitAll(page)).toEqual([]);
});

test('a photo that fails to load becomes a quiet tonal block, not a broken image', async ({ page }) => {
  await page.route(/\/(editorial\/[a-z]+|design\/campaign-(strength|movement)[\w-]*|assets\/(cover|campaign|share)-[\w-]+)\.webp$/  /* not ?import module requests */, (route) => route.fulfill({ status: 404, body: '' }));
  await demo(page);
  await expect(page.locator('[data-photo-missing]').first()).toBeAttached();
  expect(await broken(page)).toEqual([]);
});
