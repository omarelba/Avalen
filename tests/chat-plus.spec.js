import { test, expect } from '@playwright/test';
// Phase 5 chat: unread divider, search, links, stars, contact info, wallpaper, and the coach's pin/mute/archive.
const nav = (page, name) => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true });
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('avalen.workspace.v1')));
async function demo(page) { await page.goto('/'); await page.getByRole('button', { name: 'Explore demo' }).click(); await expect(page.getByRole('heading', { name: /Make it count,/ })).toBeVisible(); }
async function seed(page) {
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('avalen.workspace.v1')); const c = d.clients[0].id; const now = Date.now();
    const add = (id, from, text, mins, read = true) => d.messages.push({ id, clientId: c, from, text, context: '', at: new Date(now - mins * 60000).toISOString(), read });
    add('p5-link', 'coach', 'Mobility routine: https://example.com/mobility', 300);
    add('p5-old', 'client', 'Thanks, will try it tonight', 290);
    add('p5-new1', 'client', 'Squats felt heavy today', 30, false);
    add('p5-new2', 'client', 'Should I drop the weight?', 29, false);
    localStorage.setItem('avalen.workspace.v1', JSON.stringify(d));
  });
  await page.locator('.role-select select').selectOption('coach');
  await page.reload();
  await nav(page, 'Chats').click();
}

test('a coach sees unread messages under a divider, searches, follows links and stars a message', async ({ page }) => {
  await demo(page); await seed(page);
  await page.getByRole('button', { name: 'Open conversation with Jordan Williams', exact: true }).click();
  await expect(page.getByRole('separator').filter({ hasText: '2 unread messages' })).toBeVisible();
  const link = page.getByRole('link', { name: 'https://example.com/mobility' });
  await expect(link).toHaveAttribute('href', 'https://example.com/mobility');
  await expect(link).toHaveAttribute('rel', /noopener/);
  await page.getByRole('button', { name: 'Search this chat', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search this chat' }).fill('squat');
  await expect(page.getByText('1 of 1')).toBeVisible();
  await expect(page.locator('.chat-bubble mark')).toHaveText('Squat');
  await page.getByRole('button', { name: 'Close search', exact: true }).click();
  await page.locator('.chat-bubble').filter({ hasText: 'Thanks, will try it tonight' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Star' }).click();
  await expect.poll(async () => (await state(page)).messages.find((m) => m.id === 'p5-old').starred).toEqual({ coach: true });
  await page.getByRole('button', { name: 'Contact info', exact: true }).click();
  const info = page.getByRole('dialog', { name: 'Contact info' });
  await expect(info.getByRole('heading', { name: 'Jordan Williams' })).toBeVisible();
  await expect(info.getByText('Starred · 1')).toBeVisible();
  await expect(info.getByText('Links · 1')).toBeVisible();
  await info.getByRole('button', { name: /Thanks, will try it tonight/ }).click();
  await expect(info).toBeHidden();
  // Unstar is personal and reversible.
  await page.locator('.chat-bubble').filter({ hasText: 'Thanks, will try it tonight' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Unstar' }).click();
  await expect.poll(async () => (await state(page)).messages.find((m) => m.id === 'p5-old').starred).toBeUndefined();
});

test('a wallpaper is kept on this device for one chat; pin, mute and archive organise the chat list', async ({ page }) => {
  await demo(page); await seed(page);
  await page.getByRole('button', { name: 'Open conversation with Jordan Williams', exact: true }).click();
  await page.getByRole('button', { name: 'Contact info', exact: true }).click();
  await page.getByRole('dialog', { name: 'Contact info' }).getByRole('button', { name: 'Wallpaper', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Chat wallpaper' });
  await sheet.getByRole('radio', { name: 'Dusk' }).click();
  await sheet.getByRole('button', { name: 'Set wallpaper' }).click();
  await expect(sheet).toBeHidden();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('avalen.chat.wallpaper.v1')));
  expect(Object.values(stored.chats)[0]).toMatchObject({ kind: 'preset', value: 'dusk' });
  expect(stored.default).toBeUndefined();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('log', { name: 'Conversation history' })).toHaveClass(/wall-dusk/);
  await page.getByRole('button', { name: 'Back to chats', exact: true }).click();

  await page.getByRole('button', { name: 'Options for Maya Chen', exact: true }).click();
  await page.getByRole('button', { name: /Pin chat/ }).click();
  await expect(page.locator('.inbox-row').first()).toContainText('Maya Chen');
  await page.getByRole('button', { name: 'Options for Jordan Williams', exact: true }).click();
  await page.getByRole('button', { name: /^Mute/ }).click();
  await expect(nav(page, 'Chats')).not.toContainText('2');
  await page.getByRole('button', { name: 'Options for Liam Parker', exact: true }).click();
  await page.getByRole('button', { name: /Archive chat/ }).click();
  await expect(page.getByRole('button', { name: 'Open conversation with Liam Parker', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: /^Archived/ }).click();
  await expect(page.getByRole('button', { name: 'Open conversation with Liam Parker', exact: true })).toBeVisible();
  const prefs = (await state(page)).coach.chatPrefs;
  expect(prefs.pinned).toHaveLength(1); expect(prefs.muted).toHaveLength(1); expect(prefs.archived).toHaveLength(1);
});
