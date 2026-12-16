import { test, expect } from '@playwright/test';
import { fixture } from './helpers/service.js';

// Master brief, Phase 2: the "Try a workout" sample. It is skippable at every step, uses only
// sample data (no workspace writes, no requests), survives double taps and Back, and hands
// off to the real coach-code path without marking anything as done.
const workspace = (page) => page.evaluate(() => localStorage.getItem('avalen.workspace.v1'));
const demoKey = (page) => page.evaluate(() => localStorage.getItem('avalen.ui.demo.v1'));
const sheet = (page) => page.getByRole('dialog', { name: 'Try Avalen' });
const primary = (page) => sheet(page).locator('.demo-actions .primary');
async function open(page) {
  await page.goto('/?connected=0');
  await expect(page.getByRole('heading', { name: /Realize your/ })).toBeVisible();
  await page.getByRole('button', { name: 'Try a workout' }).click();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).locator('.demo-progress')).toHaveText('1 of 3');
}
// A fresh press, as a person would make it (the button ignores a repeat within 350 ms).
async function press(page) { await page.waitForTimeout(400); await primary(page).click(); }

test('the three sample steps write nothing and send nothing; the recap lists what was tried', async ({ page }) => {
  const requests = [];
  page.on('request', (r) => { if (/\/api\//.test(r.url())) requests.push(r.url()); });
  await open(page);
  const before = await workspace(page);
  // 1. Log one set: change the weight, log, see the saved row with the chosen values.
  await sheet(page).getByRole('button', { name: 'More weight' }).click();
  await press(page);
  await expect(sheet(page).getByText('Set 1 saved')).toBeVisible();
  await expect(sheet(page).locator('.demo-set-row')).toContainText('62.5');
  // A second press right away is the same press, not "Continue".
  await primary(page).click();
  await expect(sheet(page).locator('.demo-progress')).toHaveText('1 of 3');
  await press(page);
  // 2. The meal: protein closes exactly at its goal; the outcome is written out.
  await expect(sheet(page).locator('.demo-progress')).toHaveText('2 of 3');
  await press(page);
  await expect(sheet(page).locator('.demo-hint')).toContainText('Protein goal reached: 120 of 120 g');
  await expect(sheet(page).getByLabel(/Protein: 120 of 120 g/)).toBeVisible();
  // Back keeps the logged set and cannot log it twice.
  await sheet(page).getByRole('button', { name: 'Back' }).click();
  await expect(sheet(page).getByText('Set 1 saved')).toBeVisible();
  await expect(primary(page)).toHaveText(/Continue/);
  await press(page); await press(page);
  // 3. Recovery: Tomorrow, then Now; shading and the sentence change together and back.
  await expect(sheet(page).locator('.demo-progress')).toHaveText('3 of 3');
  const hot = () => sheet(page).locator('.body-muscle.is-hot').count();
  const nowHot = await hot();
  expect(nowHot).toBeGreaterThan(0);
  await sheet(page).getByRole('button', { name: 'Tomorrow' }).click();
  await expect(sheet(page).locator('.demo-hint')).toContainText('recovering tomorrow');
  expect(await hot()).toBe(0);
  await sheet(page).getByRole('button', { name: 'Now' }).click();
  await expect(sheet(page).locator('.demo-hint')).toContainText('still hot now');
  expect(await hot()).toBe(nowHot);
  await expect(sheet(page).getByText(/illustrative training estimate/)).toBeVisible();
  await press(page);
  const recap = sheet(page).locator('.demo-summary li');
  await expect(recap).toHaveCount(3);
  await expect(recap.nth(0)).toContainText('62.5');
  expect(await workspace(page)).toBe(before);
  expect(requests).toEqual([]);
  // Connect hands off to the existing code path; nothing is marked as joined or onboarded.
  await press(page);
  await expect(page.getByRole('dialog', { name: 'Make it personal.' })).toBeVisible();
  expect(await demoKey(page)).toBe('completed');
  expect(JSON.parse(await workspace(page)).onboarded).toBeFalsy();
});

for (const step of [1, 2, 3]) {
  test(`Skip works at step ${step} and changes no eligibility`, async ({ page }) => {
    await open(page);
    const before = await workspace(page);
    if (step > 1) { await press(page); await press(page); }
    if (step > 2) { await press(page); await press(page); }
    await expect(sheet(page).locator('.demo-progress')).toHaveText(`${step} of 3`);
    await sheet(page).getByRole('button', { name: 'Skip', exact: true }).click();
    await expect(sheet(page)).toHaveCount(0);
    expect(await demoKey(page)).toBe('skipped');
    expect(await workspace(page)).toBe(before);
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /walkthrough/i.test(k)))).toEqual([]);
    // The sample stays available as a replay.
    await expect(page.getByRole('button', { name: 'Try the sample again' })).toBeVisible();
  });
}

test('an untried step is not claimed in the recap, and blocked storage still lets the sample run', async ({ page }) => {
  await page.addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'avalen.ui.demo.v1') throw new Error('denied'); return set.call(this, k, v); }; });
  await open(page);
  await press(page); await press(page); // log, continue
  await press(page); await press(page); // meal, continue
  await press(page);                    // recovery: continue without exploring
  const recap = sheet(page).locator('.demo-summary li');
  await expect(recap).toHaveCount(2);
  await expect(sheet(page).locator('.demo-summary')).not.toContainText('recovery');
  await sheet(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(sheet(page)).toHaveCount(0);
  expect(await demoKey(page)).toBeNull();
});

test('a client can replay the sample from More; it returns to Home and changes no records', async ({ page }) => {
  await page.goto('/?connected=0');
  await page.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await page.goto('/?connected=0#/client/you');
  const before = await workspace(page);
  await page.getByRole('button', { name: /Try the sample workout/ }).click();
  await expect(sheet(page)).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Try the sample workout/ })).toBeFocused();
  expect(await workspace(page)).toBe(before);
});

test('connected welcome: the sample opens before the server answers; “I have a coach code” goes to the client sign-up', async ({ page }) => {
  const service = await fixture();
  try {
    await page.goto(`${service.base}/?connected=1`);
    await page.getByRole('button', { name: 'Try a workout' }).click();
    await expect(sheet(page)).toBeVisible();
    await sheet(page).getByRole('button', { name: 'Skip', exact: true }).click();
    await page.getByRole('button', { name: 'I have a coach code' }).click();
    await expect(page.getByRole('heading', { name: 'Create your account.' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Step 2 of 3' })).toBeVisible();
  } finally {
    await service.close();
  }
});
