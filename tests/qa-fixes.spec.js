import { test, expect } from '@playwright/test';
import { fixture } from './helpers/service.js';

// Regressions for the December 2026 whole-app QA pass.
async function demo(page, { role = 'client', lang } = {}) {
  await page.goto('/?connected=0');
  await page.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await expect(page.locator('nav.bottom-nav')).toBeVisible();
  if (lang) {
    await page.evaluate((lang) => localStorage.setItem('avalen.language', lang), lang);
    await page.reload();
    await expect(page.locator('nav.bottom-nav')).toBeVisible();
  }
  if (role === 'coach') await page.locator('.role-select select').selectOption('coach');
}

test('a set that fails to save offline can be retried, or the logger closed, from inside the logger', async ({ page, context }) => {
  const service = await fixture();
  try {
    const invite = await service.call('/api/invitations', { method: 'POST', account: service.coach, body: { clientId: service.coach.data.clients[0].id } });
    await service.call('/api/join', { method: 'POST', body: { phone: '+20 100 123 4567', invite: invite.invite, email: 'client@test.app', password: 'client-password-123' } });
    await page.goto(`${service.base}/?connected=1#/client/today`);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByLabel('Email', { exact: true }).fill('client@test.app');
    await page.getByLabel('Password', { exact: true }).fill('client-password-123');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.locator('nav.bottom-nav')).toBeAttached();
    await page.evaluate(() => sessionStorage.setItem('avalen.editorial.splash', 'seen'));
    await page.reload();
    await page.getByRole('button', { name: /Start Workout/ }).first().click();
    const logger = page.locator('dialog[open].workout-modal');
    const logSet = logger.getByRole('button', { name: 'Log set 1', exact: true });
    await expect(logSet).toBeVisible();

    await context.setOffline(true);
    await logSet.click();
    const recovery = logger.locator('.logger-recovery');
    await expect(recovery).toBeVisible();
    await expect(recovery).toBeInViewport();
    await expect(recovery).toContainText('Your last change wasn’t saved.');

    // Closing works while the action is unconfirmed, and the page notice can then be reached.
    await logger.getByRole('button', { name: 'Close dialog' }).click();
    await expect(logger).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Retry unsaved action' })).toBeVisible();
    await page.getByRole('button', { name: /Resume workout|Start Workout/ }).first().click();
    await expect(logger.locator('.logger-recovery')).toBeVisible();

    await context.setOffline(false);
    await logger.getByRole('button', { name: 'Retry unsaved action' }).click();
    await expect(logger.locator('.logger-recovery')).toHaveCount(0);
    await expect(logger.getByRole('button', { name: 'Log set 2', exact: true })).toBeVisible();
    const saved = await service.call('/api/workspace', { account: service.coach });
    expect(Object.values(saved.data.drafts).flatMap((draft) => draft.sets)).toHaveLength(1);
  } finally {
    await service.close();
  }
});

test('the logger reads weights typed with Arabic digits and an Arabic decimal mark', async ({ page }) => {
  await demo(page);
  await page.getByRole('button', { name: /Start Workout/ }).first().click();
  const weight = page.getByRole('spinbutton', { name: 'Weight (kg)', exact: true });
  await weight.fill('');
  await weight.pressSequentially('٦٢٫٥');
  await expect(weight).toHaveValue('62.5');
  await weight.press('ArrowUp');
  await expect(weight).toHaveValue('65');
  await page.getByRole('button', { name: 'Log set 1', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit set 1', exact: true })).toBeVisible();
  const draft = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('avalen.workspace.v1')).drafts)[0]);
  expect(draft.sets[0].weight).toBe(65);
});

test('at 320px in Arabic the header fits and the settings button is on screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await demo(page, { lang: 'ar' });
  for (const role of ['client', 'coach']) {
    if (role === 'coach') await page.locator('.role-select select').selectOption('coach');
    const box = await page.locator('header.app-header button:visible').last().boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('Arabic month names in the revenue chart are not cut off', async ({ page }) => {
  await demo(page, { role: 'coach', lang: 'ar' });
  await page.goto('/?connected=0#/coach/business');
  const labels = page.locator('.pay-bars small');
  await expect(labels).toHaveCount(6);
  const clipped = await labels.evaluateAll((nodes) => nodes.filter((n) => getComputedStyle(n).textOverflow === 'ellipsis' && n.scrollWidth > n.clientWidth).length);
  expect(clipped).toBe(0);
});

test('the recovery preview and progress charts are fully translated', async ({ page }) => {
  await demo(page, { lang: 'ar' });
  await page.goto('/?connected=0#/client/progress?tab=Recovery');
  const preview = page.getByRole('group', { name: 'معاينة التعافي' });
  await expect(preview).toContainText('غدًا');
  await expect(preview).toContainText('بعد يومين');
  await expect(preview).not.toContainText('Tomorrow');
  await page.goto('/?connected=0#/client/progress?tab=Body');
  const charts = await page.locator('[aria-label*="استخدم مفاتيح الأسهم"]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('aria-label')));
  for (const label of charts) expect(label).not.toMatch(/weight|bodyFat|muscle/);
});

test('consistency days stay at least 24px and today is in view on a 320px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await demo(page);
  await page.goto('/?connected=0#/client/progress?tab=Consistency');
  const grid = page.locator('.heatmap');
  await expect(grid).toBeVisible();
  const today = grid.locator('button').last();
  expect((await grid.locator('button').first().boundingBox()).width).toBeGreaterThanOrEqual(24);
  await expect(today).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test('short tabs and habit steppers are large enough to tap', async ({ page }) => {
  await demo(page);
  await page.goto('/?connected=0#/client/plan?tab=Habits');
  await page.getByRole('tab', { name: 'Habits', exact: true }).click();
  for (const box of await page.locator('[role="tab"]').evaluateAll((nodes) => nodes.filter((n) => n.offsetParent).map((n) => n.getBoundingClientRect().width))) expect(box).toBeGreaterThanOrEqual(44);
  const stepper = page.getByRole('button', { name: /^Decrease / }).first();
  expect((await stepper.boundingBox()).width).toBeGreaterThanOrEqual(40);
});

test('the built app does not allow connections to localhost', async () => {
  const service = await fixture();
  try {
    const html = await (await fetch(`${service.base}/`)).text();
    const policy = html.match(/connect-src([^;]*)/)[1];
    expect(policy).not.toMatch(/localhost|127\.0\.0\.1/);
  } finally {
    await service.close();
  }
});

test('the rest timer is translated in Arabic and one logged set reads as singular', async ({ page }) => {
  await demo(page);
  await page.getByRole('button', { name: /Start Workout/ }).first().click();
  await page.getByRole('button', { name: 'Log set 1', exact: true }).click();
  await expect(page.locator('.logger-rest')).toContainText('Set 2 of 3 is next');
  await page.getByRole('button', { name: 'Close dialog' }).first().click();
  await expect(page.locator('.home-today-content')).toContainText('1 set logged · saved');
  await page.evaluate(() => localStorage.setItem('avalen.language', 'ar'));
  await page.reload();
  await page.getByRole('button', { name: /استئناف التمرين/ }).first().click();
  const rest = page.locator('.logger-rest');
  await expect(rest).toBeVisible();
  // Numbers sit inside invisible direction marks in Arabic sentences; compare without them.
  const text = (await rest.textContent()).replace(/[\u2066-\u2069]/g, '');
  expect(text).toContain('المجموعة 2 من 3');
  expect(text).not.toMatch(/is next|Next set|log when ready/);
});
