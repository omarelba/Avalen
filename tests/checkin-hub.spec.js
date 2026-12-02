import { test, expect } from '@playwright/test';
import { answerCheckin } from './helpers/checkin-flow.js';

// Phase 4: the check-in hub (next check-in card, timeline, living progress report), the
// guided flow's ruler and detent sliders, and the check-in card in the chat.
async function demo(p) { await p.goto('/'); await p.getByRole('button', { name: 'Explore demo' }).click(); await expect(p.getByRole('heading', { name: /Make it count,/ })).toBeVisible(); }
async function hub(p) { await p.goto('/#/client/coach?tab=Check-in'); await expect(p.locator('.checkin-next')).toBeVisible(); }
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('avalen.workspace.v1')));

test('the hub shows the next check-in and a living progress report built from the records', async ({ page: p }) => {
  await demo(p); await hub(p);
  const card = p.locator('.checkin-next');
  await expect(card.locator('.eyebrow')).toHaveText(/NEXT CHECK-IN|DUE TODAY|OVERDUE|SUBMITTED TODAY/);
  await expect(card).toContainText(/Every \d+ days · set by your coach/);
  await expect(card.getByRole('button', { name: /Start check-in|Edit today’s check-in/ })).toBeVisible();
  await card.getByRole('button', { name: 'View progress report', exact: true }).click();
  const preview = p.getByRole('dialog', { name: /^Progress_Report_.+\.pdf$/ });
  await expect(preview.locator('.pdf-pages img').first()).toBeVisible({ timeout: 15000 });
  await expect(preview.getByRole('button', { name: 'Save PDF', exact: true })).toBeEnabled();
});

test('a sent check-in appears in the timeline and as a chat card with its own PDF', async ({ page: p }) => {
  await demo(p); await hub(p);
  await p.locator('.checkin-next').getByRole('button', { name: /Start check-in|Edit today’s check-in/ }).click();
  const dialog = p.getByRole('dialog', { name: 'Your check-in', exact: true });
  await expect(dialog.getByRole('slider', { name: 'Weight', exact: true })).toBeVisible();
  await answerCheckin(p, { 'Weight (kg)': '80.2' });
  const saved = (await state(p)).checkins.at(-1);
  expect(saved.answers.weight ?? saved.weight).toBe(80.2);
  const message = (await state(p)).messages.filter((m) => m.kind === 'checkin' && m.checkinId === saved.id);
  expect(message).toHaveLength(1);

  await expect(p.locator('.checkin-summary').first()).toContainText('Pending review');
  await expect(p.locator('.checkin-summary').first()).toContainText('80.2 kg');

  await p.goto('/#/client/chat');
  const chat = p.locator('.chat-screen');
  const cardInChat = chat.locator('.checkin-message').last();
  await expect(cardInChat).toContainText(/Week \d+ check-in/);
  await expect(cardInChat).toContainText('Pending review');
  await cardInChat.getByRole('button', { name: 'View PDF', exact: true }).click();
  const preview = p.getByRole('dialog', { name: /^Check-in_.+\.pdf$/ });
  await expect(preview.locator('.pdf-pages img').first()).toBeVisible({ timeout: 15000 });

  // Correcting today's check-in updates the same card rather than posting another.
  await preview.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await hub(p);
  await p.getByRole('button', { name: 'Edit today’s check-in', exact: true }).click();
  await answerCheckin(p, { 'Weight (kg)': '80.4' });
  expect((await state(p)).messages.filter((m) => m.kind === 'checkin')).toHaveLength(message.length);
});

test('ratings work as a five-detent slider: tap or drag, and a choice moves on', async ({ page: p }) => {
  await demo(p); await hub(p);
  await p.locator('.checkin-next').getByRole('button', { name: /Start check-in|Edit today’s check-in/ }).click();
  const dialog = p.getByRole('dialog', { name: 'Your check-in', exact: true });
  for (let i = 0; i < 20 && !(await dialog.locator('.detent-slider').count()); i++) {
    for (const input of await dialog.locator('.checkin-number input[required]').all()) await input.fill('80');
    if (await dialog.getByRole('button', { name: 'Send check-in', exact: true }).count()) break;
    const next = dialog.getByRole('button', { name: 'Continue', exact: true });
    if (await next.isEnabled()) await next.click(); else await dialog.getByRole('button', { name: /^(Skip|Next)$/ }).click();
  }
  const slider = dialog.locator('.detent-slider');
  test.skip(!(await slider.count()), 'The demo plan has no rating question.');
  const title = await dialog.locator('.checkin-rating h2').textContent();
  const step = await dialog.locator('.checkin-flow-nav small').textContent();
  // Drag from the first detent to the fourth.
  const one = await slider.getByRole('button', { name: `${title}: 1`, exact: true }).boundingBox();
  const four = await slider.getByRole('button', { name: `${title}: 4`, exact: true }).boundingBox();
  await p.mouse.move(one.x + one.width / 2, one.y + one.height / 2);
  await p.mouse.down();
  await p.mouse.move(four.x + four.width / 2, four.y + four.height / 2, { steps: 8 });
  await expect(slider.getByRole('button', { name: `${title}: 4`, exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(slider.locator('button.is-on')).toHaveCount(4);
  await p.mouse.up();
  await expect(dialog.locator('.checkin-flow-nav small')).not.toHaveText(step);
});
