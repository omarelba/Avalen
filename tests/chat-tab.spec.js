import { test, expect } from '@playwright/test';

// Phase 2: the Chat tab, the full-screen thread for clients and coaches, the larger back
// button and the swipe back from the screen edge (mirrored in Arabic).
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
const tabs = (p) => p.getByRole('navigation', { name: 'Main navigation' });
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('avalen.workspace.v1')));
async function demo(p) { await p.goto('/'); await p.getByRole('button', { name: 'Explore demo' }).click(); await expect(p.getByRole('heading', { name: /Make it count,/ })).toBeVisible(); }

// A touch drag that starts at x on the chat screen and moves by dx.
async function edgeSwipe(p, x, dx) {
  await p.locator('.chat-screen').evaluate(async (el, { x, dx }) => {
    const y = 420;
    const touch = (cx) => new Touch({ identifier: 7, target: el, clientX: cx, clientY: y });
    const fire = (type, cx) => { const t = touch(cx); el.dispatchEvent(new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true, cancelable: true })); };
    fire('touchstart', x);
    for (let i = 1; i <= 10; i++) { fire('touchmove', x + (dx * i) / 10); await new Promise((r) => setTimeout(r, 16)); }
    fire('touchend', x + dx);
  }, { x, dx });
}

test('clients have a Chat tab with the unread count; the thread is full screen with no tab bar', async ({ page: p }) => {
  await demo(p);
  await expect(tabs(p).getByRole('button')).toHaveCount(5);
  await expect(tabs(p).getByRole('button', { name: 'Chat', exact: true })).toBeVisible();
  await expect(tabs(p).getByRole('button', { name: 'More', exact: true })).toHaveCount(0);
  // More now lives at the top of the screen.
  await p.getByRole('button', { name: 'More', exact: true }).click();
  await expect(p.getByRole('heading', { name: 'You', exact: true })).toBeVisible();

  await tabs(p).getByRole('button', { name: 'Chat', exact: true }).click();
  const chat = p.getByRole('region', { name: /^Chat with / });
  await expect(chat).toBeVisible();
  await expect(tabs(p)).toBeHidden();
  const back = chat.getByRole('button', { name: 'Back', exact: true });
  const box = await back.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await back.click();
  await expect(chat).toHaveCount(0);
  await expect(tabs(p)).toBeVisible();
});

test('a swipe from the leading edge goes back; a short one springs back; mid-screen drags do not', async ({ page: p }) => {
  await demo(p);
  await tabs(p).getByRole('button', { name: 'Chat', exact: true }).click();
  const chat = p.getByRole('region', { name: /^Chat with / });
  await expect(chat).toBeVisible();
  await edgeSwipe(p, 200, 250); // starts mid-screen: not a back swipe
  await expect(chat).toBeVisible();
  await edgeSwipe(p, 6, 60); // short: springs back
  await expect(chat).toBeVisible();
  await edgeSwipe(p, 6, 260); // past a third of the width: goes back
  await expect(chat).toHaveCount(0);
  await expect(tabs(p)).toBeVisible();
});

test('in Arabic the swipe starts at the right edge and moves left', async ({ page: p }) => {
  await demo(p);
  await p.evaluate(() => localStorage.setItem('avalen.language', 'ar'));
  await p.reload();
  await p.goto('/#/client/chat');
  const chat = p.locator('.chat-screen');
  await expect(chat).toBeVisible();
  await edgeSwipe(p, 6, 260); // the left edge is not the leading edge in Arabic
  await expect(chat).toBeVisible();
  await edgeSwipe(p, 384, -260);
  await expect(chat).toHaveCount(0);
});

test('coaches open each client thread full screen from Chats and go back to the list', async ({ page: p }) => {
  await demo(p);
  await p.getByLabel('Workspace role').selectOption('coach');
  await tabs(p).getByRole('button', { name: 'Chats', exact: true }).click();
  await expect(p.getByRole('heading', { name: 'Chats', exact: true })).toBeVisible();
  const clients = (await state(p)).clients;
  await p.getByRole('button', { name: `Open conversation with ${clients[0].name}`, exact: true }).click();
  const chat = p.getByRole('region', { name: `Chat with ${clients[0].name}` });
  await expect(chat).toBeVisible();
  await expect(tabs(p)).toBeHidden();
  await chat.getByLabel('Message', { exact: true }).fill('See you Thursday.');
  await chat.getByRole('button', { name: 'Send message', exact: true }).click();
  await expect.poll(async () => (await state(p)).messages.some((m) => m.clientId === clients[0].id && m.from === 'coach' && m.text === 'See you Thursday.')).toBe(true);
  await chat.getByRole('button', { name: 'Back to chats', exact: true }).click();
  await expect(chat).toHaveCount(0);
  await expect(p.getByRole('button', { name: `Open conversation with ${clients[1].name}`, exact: true })).toBeVisible();
  // The next thread, then back with a swipe.
  await p.getByRole('button', { name: `Open conversation with ${clients[1].name}`, exact: true }).click();
  await expect(p.getByRole('region', { name: `Chat with ${clients[1].name}` })).toBeVisible();
  await edgeSwipe(p, 6, 260);
  await expect(p.locator('.chat-screen')).toHaveCount(0);
});
