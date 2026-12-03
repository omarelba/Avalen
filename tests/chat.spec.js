import { test, expect } from '@playwright/test';

// The client's coach chat opens full screen: grouped bubbles, swipe to reply, press and
// hold for reactions, a held mic for voice notes and sharing a finished workout.
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('avalen.workspace.v1')));
const installMicrophone = () => {
  Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: async () => {
    const context = new AudioContext(); await context.resume();
    const oscillator = context.createOscillator(), destination = context.createMediaStreamDestination();
    oscillator.connect(destination); oscillator.start();
    return destination.stream;
  } });
};
async function openChat(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await page.getByRole('navigation', { name: 'Main navigation' }).waitFor();
  await page.getByRole('button', { name: 'Chat', exact: true }).filter({ visible: true }).click();
  await expect(page.getByRole('region', { name: /^Chat with/ })).toBeVisible();
}

test('the chat is full screen, sends, replies by swipe, and reacts from the press-and-hold menu', async ({ page }) => {
  await openChat(page);
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).not.toBeInViewport();
  await expect(page).toHaveURL(/#\/client\/chat/);

  const composer = page.getByLabel('Message', { exact: true });
  await composer.fill('Felt strong today.');
  await page.getByRole('button', { name: 'Send message' }).click();
  await composer.fill('Knee was fine.');
  await page.keyboard.press('Enter');
  const mine = page.locator('.chat-row.is-mine');
  await expect(mine.last()).toContainText('Knee was fine.');
  // Two quick messages from the same person group together: the time shows once.
  await expect(mine.last()).not.toHaveClass(/is-first/);
  await expect(mine.nth(-2).locator('.chat-meta')).toBeHidden();

  // Swipe the coach's message sideways to reply to it.
  const coachBubble = page.locator('.chat-row:not(.is-mine) .chat-bubble').first();
  const box = await coachBubble.boundingBox();
  await page.mouse.move(box.x + 30, box.y + box.height / 2);
  await page.mouse.down();
  for (let dx = 10; dx <= 120; dx += 10) await page.mouse.move(box.x + 30 + dx, box.y + box.height / 2);
  await page.mouse.up();
  await expect(page.locator('.chat-reply-bar')).toContainText('Replying to your coach');
  await composer.fill('Will do.');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.locator('.chat-reply-bar')).toHaveCount(0);
  await expect(mine.last().locator('.chat-quote')).toContainText('Coach');
  const saved = (await state(page)).messages.at(-1);
  expect(saved.replyTo.from).toBe('coach');

  // Press and hold (or the keyboard) opens the menu; react, then remove the reaction.
  await coachBubble.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu', { name: 'Message options' });
  await menu.getByRole('button', { name: 'React with 🔥' }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.locator('.chat-row:not(.is-mine)').first().locator('.chat-reactions')).toContainText('🔥');
  const coachMessage = (await state(page)).messages.find((m) => m.from === 'coach');
  expect(coachMessage.reactions).toEqual({ client: '🔥' });
  await coachBubble.click({ button: 'right' });
  await page.getByRole('menu', { name: 'Message options' }).getByRole('button', { name: 'React with 🔥' }).click();
  await expect(page.locator('.chat-row:not(.is-mine)').first().locator('.chat-reactions')).toHaveCount(0);

  // Back returns to where the chat was opened from, with the tab bar.
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeInViewport();
});

test('a held mic records and sends a voice note; sliding away cancels it', async ({ page }) => {
  await openChat(page);
  await page.evaluate(installMicrophone);
  const before = (await state(page)).messages.length;
  const mic = page.getByRole('button', { name: 'Hold to record a voice note' });
  const box = await mic.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;

  // Slide away to cancel.
  await page.mouse.move(x, y); await page.mouse.down();
  await expect(page.locator('.chat-recording')).toBeVisible();
  await page.waitForTimeout(900);
  await page.mouse.move(x - 140, y);
  await expect(page.locator('.chat-recording-cancel')).toHaveText('Release to cancel');
  await page.mouse.up();
  await expect(page.locator('.chat-recording')).toHaveCount(0);
  expect((await state(page)).messages.length).toBe(before);

  // Hold, then release to send.
  await page.mouse.move(x, y); await page.mouse.down();
  await expect(page.locator('.chat-recording-time')).toHaveText(/0:0[1-9]/, { timeout: 4000 });
  await page.mouse.up();
  await expect(page.locator('.chat-row.is-mine .voice-bubble').last()).toBeVisible();
  const note = (await state(page)).messages.at(-1);
  expect(note.audio?.id).toBeTruthy();
  expect(note.audio.duration).toBeGreaterThan(0.5);
  await page.locator('.chat-row.is-mine .voice-rate').last().click();
  await expect(page.locator('.chat-row.is-mine .voice-rate').last()).toHaveText('1.5×');
});

test('a finished workout can be shared into the chat as a card', async ({ page }) => {
  await openChat(page);
  await page.getByRole('button', { name: 'Attach' }).click();
  const sheet = page.getByRole('dialog', { name: 'Attach' });
  await sheet.locator('.chat-attach-option').filter({ hasText: /sets/ }).first().click();
  await expect(page.locator('.chat-row.is-mine .chat-workout-card').last()).toBeVisible();
  const card = (await state(page)).messages.at(-1).card;
  expect(card).toMatchObject({ type: 'workout' });
  expect(card.sets).toBeGreaterThan(0);
});
