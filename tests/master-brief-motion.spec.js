import { test, expect } from '@playwright/test';

// Master brief, Phase 3: motion and handoffs. Each test samples what is on screen frame by
// frame (requestAnimationFrame) or checks the one state that must hold after an action.
test.use({ viewport: { width: 375, height: 812 } });
const weight = (page) => page.getByRole('spinbutton', { name: 'Weight (kg)', exact: true });
async function demo(page) {
  await page.goto('/?connected=0');
  await page.getByRole('button', { name: 'Explore demo', exact: true }).click();
}
// Record a property of the page on every frame while `action` runs.
async function frames(page, probe, action, ms = 700) {
  await page.evaluate(({ probe, ms }) => {
    window.__frames = []; const fn = new Function(`return (${probe})`); const t0 = performance.now();
    const tick = () => { window.__frames.push(fn()); if (performance.now() - t0 < ms) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }, { probe, ms });
  await action();
  await page.waitForTimeout(ms + 100);
  return page.evaluate(() => window.__frames);
}

test('logging a set highlights exactly that row; the next button stays neutral; one announcement', async ({ page }) => {
  await demo(page);
  await page.getByRole('button', { name: /Start Workout/ }).click();
  await expect(page.locator('.logger-set-row.just-saved')).toHaveCount(0);
  await weight(page).fill('62.5');
  await page.getByRole('button', { name: 'Log set 1', exact: true }).click();
  await expect(page.locator('.logger-set-row.just-saved')).toHaveCount(1);
  await expect(page.locator('.logger-set-row.just-saved')).toContainText('62.5');
  await expect(page.locator('.logger-feedback')).toHaveText(/Set 1 saved · 62\.5 kg × 10/);
  await expect(page.getByRole('button', { name: 'Log set 2', exact: true })).not.toHaveClass(/set-just-logged/);
  // Only one polite region speaks for a save.
  const speaking = await page.locator('.workout-modal [role="status"]').evaluateAll((nodes) => nodes.filter((n) => n.textContent.trim()).length);
  expect(speaking).toBe(1);
  await expect(page.locator('.logger-set-row.just-saved')).toHaveCount(0, { timeout: 3000 });
  // Undo leaves no highlight behind.
  await page.getByRole('button', { name: 'Undo set 1', exact: true }).click();
  await expect(page.locator('.logger-set-row.just-saved')).toHaveCount(0);
});

test('Start → Resume keeps the session card the same size', async ({ page }) => {
  await demo(page);
  const hero = page.locator('.home-today-session');
  const before = await hero.boundingBox();
  await page.getByRole('button', { name: /Start Workout/ }).click();
  await page.getByRole('button', { name: 'Log set 1', exact: true }).click();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  const resume = page.getByRole('button', { name: /^Resume workout:/ });
  await expect(resume).toHaveCount(1);
  await expect(hero).toHaveClass(/is-resuming/);
  const after = await hero.boundingBox();
  expect(Math.abs(after.height - before.height)).toBeLessThan(24);
  await expect(hero).toContainText('1 set logged');
  await resume.click();
  await expect(page.getByRole('button', { name: 'Log set 2', exact: true })).toBeVisible();
});

test('finishing counts up to the real totals of the result, never stopping at zero', async ({ page }) => {
  await demo(page);
  await page.getByRole('button', { name: /Start Workout/ }).click();
  await page.getByRole('button', { name: 'Log set 1', exact: true }).click();
  await page.getByRole('button', { name: 'Finish session early', exact: true }).click();
  const seen = await frames(page, `[...document.querySelectorAll('.summary-stats .motion-number')].map(n => n.textContent).join('|')`,
    () => page.getByRole('button', { name: 'Finish & see results', exact: true }).click(), 2500);
  const shown = seen.filter(Boolean);
  expect(shown.length).toBeGreaterThan(0);
  // The December design counts the totals up once when the result opens; it must land on
  // the real values, never stop at zero.
  expect(shown.at(-1).split('|')).not.toContain('0');
  await expect(page.locator('.summary-stats')).toContainText('1minute');
});

test('switching Progress to Strength never shows a blank frame', async ({ page }) => {
  await demo(page);
  await page.goto('/?connected=0#/client/progress');
  await expect(page.getByRole('tab', { name: 'Strength', exact: true })).toBeVisible();
  const seen = await frames(page, `(() => { const n = document.querySelector('.strength-list'); return n ? +getComputedStyle(n).opacity : null; })()`,
    () => page.getByRole('tab', { name: 'Strength', exact: true }).click(), 500);
  const present = seen.filter((v) => v !== null);
  expect(present.length).toBeGreaterThan(0);
  expect(Math.min(...present)).toBeGreaterThanOrEqual(0.4);
});

test('opening the exercise demonstration keeps its toggle and Log set on a standard phone', async ({ page }) => {
  await demo(page);
  await page.getByRole('button', { name: /Start Workout/ }).click();
  await page.locator('.logger-demo > summary').click();
  await page.waitForTimeout(700);
  const header = await page.locator('.workout-modal header, .logger-head, .modal-head').first().boundingBox();
  const toggle = await page.locator('.logger-demo > summary').boundingBox();
  const log = await page.getByRole('button', { name: 'Log set 1', exact: true }).boundingBox();
  const dock = await page.locator('.logger-dock-stack').boundingBox();
  expect(toggle.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
  expect(log.y + log.height).toBeLessThanOrEqual(dock.y + 1);
});

test('the Nutrition glance draws nothing against a missing target', async ({ page }) => {
  await demo(page);
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('avalen.workspace.v1')); const c = d.clients.find((x) => x.id === d.activeClientId);
    const n = c.nutrition; if (Array.isArray(n.days)) n.days.forEach((day) => { if (day) day.f = 0; }); else n.f = 0;
    localStorage.setItem('avalen.workspace.v1', JSON.stringify(d));
  });
  await page.reload();
  const fat = page.locator('.glance-macros > span').nth(2);
  await expect(fat).toHaveCount(1);
  await expect(fat.locator('small')).not.toContainText('/');
  expect(await fat.locator('i').evaluate((n) => n.style.getPropertyValue('--fill'))).toBe('0');
});
