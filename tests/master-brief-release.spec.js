import { test, expect } from '@playwright/test';

// Master brief, Phase 4: Arabic, accessibility, the keyboard and loading.
const nav = (page, name) => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true });
async function demo(page, { role = 'client', lang, theme } = {}) {
  await page.goto('/?connected=0');
  await page.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await expect(page.locator('nav.bottom-nav')).toBeVisible();
  if (lang || theme) {
    await page.evaluate(({ lang, theme }) => {
      if (lang) localStorage.setItem('avalen.language', lang);
      if (theme) { const d = JSON.parse(localStorage.getItem('avalen.workspace.v1')); d.settings = { ...d.settings, theme }; localStorage.setItem('avalen.workspace.v1', JSON.stringify(d)); }
    }, { lang, theme });
    await page.reload();
    await expect(page.locator('nav.bottom-nav')).toBeVisible();
  }
  if (role === 'coach') await page.getByLabel('Workspace role').selectOption('coach');
}

test('a blank nutrition template name shows one error, linked to the field, and focuses it once', async ({ page }) => {
  await demo(page, { role: 'coach' });
  await nav(page, 'Programs').click();
  await page.getByRole('tab', { name: 'Nutrition', exact: true }).click();
  await page.getByRole('button', { name: 'Create nutrition template' }).first().click();
  const editor = page.getByRole('dialog', { name: 'Nutrition template' });
  const name = editor.getByLabel('Template name');
  const prevented = page.evaluate(() => new Promise((resolve) => document.addEventListener('invalid', (e) => setTimeout(() => resolve(e.defaultPrevented)), { capture: true, once: true })));
  await editor.getByRole('button', { name: 'Save template', exact: true }).click();
  expect(await prevented).toBe(true); // the browser's own bubble is not shown on top
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  const described = await name.getAttribute('aria-describedby');
  await expect(page.locator(`[id="${described}"]`)).toHaveText('Please enter template name.');
  await expect(editor.getByText('Please enter template name.')).toHaveCount(1);
  // One message per invalid field and no second form-level copy.
  const alerts = await editor.getByRole('alert').allTextContents();
  expect(new Set(alerts).size).toBe(alerts.length);
  await expect(editor.locator('p.error[role="alert"]')).toHaveCount(0);
  // Typing clears it; nothing was saved.
  await name.fill('Cut');
  await expect(name).not.toHaveAttribute('aria-invalid', 'true');
  await editor.getByRole('button', { name: 'Close dialog' }).click();
  await expect(editor).toHaveCount(0);
});

test('Ask Avalen keeps the composer and Send above the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await demo(page);
  await page.getByRole('button', { name: 'Ask Avalen' }).click();
  const box = page.getByRole('textbox', { name: 'Ask Avalen a question' });
  await box.focus();
  await page.waitForTimeout(150); // let viewport.js finish its own focus sync first
  // The iOS WebView keeps its size and the keyboard covers the bottom; viewport.js reports the
  // visible area. Emulate a 336 px keyboard through the same variables it sets.
  await page.evaluate(() => { const r = document.documentElement; r.style.setProperty('--avalen-viewport-height', '508px'); r.style.setProperty('--avalen-viewport-top', '0px'); r.dataset.keyboard = 'open'; });
  const send = page.getByRole('button', { name: 'Send', exact: true });
  await page.waitForFunction(() => document.querySelector('.assistant-panel')?.getAnimations({ subtree: true }).filter((x) => x.playState === 'running' && x.effect?.getComputedTiming().iterations !== Infinity).length === 0);
  for (const target of [box, send]) {
    const rect = await target.boundingBox();
    expect(rect.y + rect.height).toBeLessThanOrEqual(508);
    expect(rect.y).toBeGreaterThan(0);
  }
  // The transcript is the only scroll area and still has room.
  const thread = await page.locator('.assistant-thread').boundingBox();
  expect(thread.height).toBeGreaterThan(80);
  await box.fill('Who needs me');
  await expect(send).toBeEnabled();
});

for (const width of [320, 375]) {
  test(`Arabic dark Nutrition glance keeps every macro readable at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await demo(page, { lang: 'ar', theme: 'dark' });
    const glance = page.locator('.glance-macros');
    await expect(glance).toBeVisible();
    const clipped = await glance.locator('small').evaluateAll((nodes) => nodes.filter((n) => n.scrollWidth > n.clientWidth + 1 || n.getBoundingClientRect().right > innerWidth || n.getBoundingClientRect().left < 0).map((n) => n.textContent));
    expect(clipped).toEqual([]);
  });
}

test('Business keeps its chrome and shows content without a blank frame after Chats', async ({ page }) => {
  await demo(page, { role: 'coach' });
  await nav(page, 'Chats').click();
  await expect(page.locator('#main-content')).toBeVisible();
  await page.evaluate(() => {
    window.__f = []; const t0 = performance.now();
    const tick = () => { const m = document.getElementById('main-content'); const nav = document.querySelector('nav.bottom-nav'); window.__f.push({ t: performance.now() - t0, text: (m?.innerText || '').trim().length, skeleton: !!m?.querySelector('.route-skeleton'), nav: !!nav && nav.getBoundingClientRect().height > 0 }); if (performance.now() - t0 < 1200) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await nav(page, 'Business').click();
  await page.waitForTimeout(1400);
  const frames = await page.evaluate(() => window.__f);
  expect(frames.every((f) => f.nav)).toBe(true);
  // From the first frame after the switch, the main area is never empty: old content, a
  // reserved placeholder or the destination.
  const after = frames.slice(1);
  expect(after.filter((f) => f.text === 0 && !f.skeleton)).toEqual([]);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
