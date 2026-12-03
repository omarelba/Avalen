import { test, expect } from '@playwright/test';
import { answerCheckin } from './helpers/checkin-flow.js';

// Phase 4: coach cadence (Monthly) and "ask for a check-in today", the due sheet on app
// open, the card pinned to Home, the kg/lb weigh-in that starts at the last weight.
test.use({ viewport: { width: 390, height: 844 } });
const nav = (p, name) => p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true });
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('avalen.workspace.v1')));
async function demo(p) { await p.goto('/'); await p.getByRole('button', { name: 'Explore demo' }).click(); await expect(p.getByRole('heading', { name: /Make it count,/ })).toBeVisible(); }
async function askForCheckinToday(p) {
  await p.getByLabel('Workspace role').selectOption('coach');
  await nav(p, 'Clients').click();
  await p.locator('.client-card').first().click();
  await p.getByRole('tab', { name: 'Check-ins', exact: true }).click();
  await p.getByRole('button', { name: 'Check-in settings', exact: true }).click();
  await p.getByRole('radio', { name: 'Monthly', exact: true }).click();
  await p.getByLabel('Ask for a check-in today').check();
  await p.getByRole('button', { name: 'Save check-in plan', exact: true }).click();
  await expect(p.getByRole('dialog', { name: /check-in settings/ })).toHaveCount(0);
  const plan = (await state(p)).clients[0].checkinPlan;
  expect(plan.intervalDays).toBe(30);
  expect(plan.requestedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await p.getByLabel('Workspace role').selectOption('client');
}

test('a coach asks for a check-in today; the client sees the sheet, chooses Later, and Home keeps a card', async ({ page: p }) => {
  await demo(p);
  await askForCheckinToday(p);
  await p.goto('/#/client/today');
  const sheet = p.getByRole('dialog', { name: 'Check-in due', exact: true });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('Your check-in is due today');
  await sheet.getByRole('button', { name: 'Later', exact: true }).click();
  await expect(sheet).toHaveCount(0);
  const card = p.getByRole('region', { name: 'Check-in due' });
  await expect(card).toContainText('Due today');
  // Shown once per visit: a reload in the same session doesn't ask again, the card stays.
  await p.reload();
  await expect(p.getByRole('heading', { name: /Make it count,/ })).toBeVisible();
  await p.waitForTimeout(1300);
  await expect(sheet).toHaveCount(0);
  await expect(card).toBeVisible();
  // The card opens the check-in itself.
  await card.getByRole('button', { name: 'Start check-in', exact: true }).click();
  await expect(p.getByRole('dialog', { name: 'Your check-in', exact: true })).toBeVisible();
  await answerCheckin(p, { 'Weight (kg)': '79.4' });
  await p.goto('/#/client/today');
  await expect(card).toHaveCount(0);
  // The next one follows the monthly cadence from today.
  await p.goto('/#/client/coach?tab=Check-in');
  await expect(p.locator('.checkin-next')).toContainText('Every 30 days');
});

test('the sheet starts the check-in straight away', async ({ page: p }) => {
  await demo(p);
  await askForCheckinToday(p);
  await p.goto('/#/client/today');
  await p.getByRole('dialog', { name: 'Check-in due', exact: true }).getByRole('button', { name: 'Start check-in', exact: true }).click();
  await expect(p.getByRole('dialog', { name: 'Your check-in', exact: true })).toBeVisible();
});

test('the weigh-in starts at the last weight and switches between kg and lb, saving kilograms', async ({ page: p }) => {
  await demo(p);
  await p.goto('/#/client/coach?tab=Check-in');
  await p.locator('.checkin-next').getByRole('button', { name: /Start check-in|Edit today’s check-in/ }).click();
  const dialog = p.getByRole('dialog', { name: 'Your check-in', exact: true });
  const kg = dialog.getByLabel('Weight (kg)', { exact: true });
  const last = await kg.inputValue();
  expect(Number(last)).toBeGreaterThan(30); // started at the last logged weight
  await dialog.getByRole('group', { name: 'Units' }).getByRole('button', { name: 'lb', exact: true }).click();
  const lb = dialog.getByLabel('Weight (lb)', { exact: true });
  await expect(lb).toHaveValue(String(Math.round(Number(last) * 2.20462 * 10) / 10));
  await lb.fill('176');
  await dialog.getByRole('group', { name: 'Units' }).getByRole('button', { name: 'kg', exact: true }).click();
  await expect(kg).toHaveValue('79.83');
  await answerCheckin(p, {});
  const row = (await state(p)).checkins.at(-1);
  expect(row.answers.weight).toBe(79.83);
});

test('a coach sets the cadence and asks for the first check-in when adding a client', async ({ page: p }) => {
  await demo(p);
  await p.getByLabel('Workspace role').selectOption('coach');
  await nav(p, 'Clients').click();
  await p.getByRole('button', { name: 'Add client', exact: true }).click();
  const form = p.getByRole('dialog', { name: 'Add a client' });
  await form.getByLabel('Full name', { exact: true }).fill('Nadia Kamel');
  await form.getByLabel('Email', { exact: true }).fill('nadia@example.com');
  await form.getByLabel('Check-ins', { exact: true }).selectOption('14');
  await form.getByLabel('Ask for the first check-in today').check();
  await form.getByRole('button', { name: 'Create client', exact: true }).click();
  await expect(form).toHaveCount(0);
  const client = (await state(p)).clients.find((c) => c.name === 'Nadia Kamel');
  expect(client.checkinPlan.intervalDays).toBe(14);
  expect(client.checkinPlan.requestedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(client.checkinPlan.fields.some((f) => f.id === 'score-soreness' && f.enabled)).toBe(true);
});
