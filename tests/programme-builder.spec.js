import { test, expect } from '@playwright/test';

// Phase 5: a roomier movement picker and exercise cards, form video status and "Add form
// video", and the queue of clients waiting for their first plan.
test.use({ viewport: { width: 390, height: 844 } });
const nav = (p, name) => p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true });
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('avalen.workspace.v1')));
async function demo(p) { await p.goto('/'); await p.getByRole('button', { name: 'Explore demo' }).click(); await expect(p.getByRole('heading', { name: /Make it count,/ })).toBeVisible(); }
async function openBuilder(p) {
  await p.getByLabel('Workspace role').selectOption('coach');
  await nav(p, 'Clients').click();
  await p.locator('.client-card').first().click();
  await p.getByRole('tab', { name: 'Plan', exact: true }).click();
  await p.getByRole('button', { name: 'Edit program' }).click();
  return p.getByRole('dialog', { name: 'Program builder' });
}

test('the movement picker lists one readable movement per row; only a ready video gets a chip', async ({ page: p }) => {
  await demo(p);
  const builder = await openBuilder(p);
  const rows = builder.locator('.exercise-library > button:not(.exercise-library-more)');
  await expect(rows.first()).toBeVisible();
  expect(await builder.locator('.exercise-library').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(1);
  for (const row of await rows.all().then((all) => all.slice(0, 6))) {
    const box = await row.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(64);
    // The full name is shown, never cut off.
    expect(await row.locator('.exercise-pick-text b').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const chip = row.locator('.video-status');
    if (await chip.count()) await expect(chip).toHaveText('Video ready');
  }
  const addButton = rows.first().locator('.exercise-pick-add');
  const size = await addButton.boundingBox();
  expect(size.width).toBeGreaterThanOrEqual(44);
});

test('a coach adds a movement, sees no video yet, attaches a form video and it shows as ready', async ({ page: p }) => {
  await demo(p);
  const builder = await openBuilder(p);
  await builder.getByLabel('Search exercise library').fill('goblet squat');
  const pick = builder.locator('.exercise-library > button').filter({ hasText: /goblet squat/i }).first();
  const name = (await pick.locator('.exercise-pick-text b').innerText()).trim();
  await pick.click();
  const card = builder.locator('.exercise-card').filter({ has: p.locator('summary', { hasText: name }) }).last();
  await expect(card.locator('summary .video-status')).toHaveCount(0);
  await expect(card.getByText('No form video yet')).toBeVisible();
  await card.getByLabel(`Add form video for ${name}`).setInputFiles('tests/fixtures/coach-video.mp4');
  await expect(card.locator('summary .video-status')).toHaveText('Video ready');
  await expect(card.getByRole('button', { name: 'Play form video' })).toBeVisible();
  await expect(card.getByText('coach-video.mp4')).toBeVisible();
  // The same movement added again reuses the video, and the picker says so.
  await expect(pick.locator('.video-status')).toHaveText('Video ready');
  await builder.getByRole('button', { name: 'Save program', exact: true }).click();
  await expect(builder).toHaveCount(0);
  const saved = (await state(p)).clients[0].program.days.flatMap((d) => d.exercises).filter((e) => e.name === name);
  expect(saved.some((e) => e.videoFile?.name === 'coach-video.mp4')).toBe(true);
});

test('new clients without a plan are queued for the coach and the badge clears once the plan is set', async ({ page: p }) => {
  await demo(p);
  await p.getByLabel('Workspace role').selectOption('coach');
  await nav(p, 'Clients').click();
  await p.getByRole('button', { name: 'Add client', exact: true }).click();
  const form = p.getByRole('dialog', { name: 'Add a client' });
  await form.getByLabel('Full name', { exact: true }).fill('Omar Hassan');
  await form.getByLabel('Email', { exact: true }).fill('omar@example.com');
  await form.getByRole('button', { name: 'Create client', exact: true }).click();
  await expect(form).toHaveCount(0);

  await nav(p, 'Home').click();
  const card = p.getByRole('region', { name: 'New members' }).getByRole('article', { name: 'Omar Hassan' });
  await expect(card).toBeVisible();
  await expect(card).toContainText('New · No plan sent');
  await expect(card).toContainText('Training and nutrition not sent yet');

  await nav(p, 'Clients').click();
  await p.getByRole('tab', { name: /^New/ }).click();
  await expect(p.locator('.client-card')).toHaveCount(1);
  await expect(p.locator('.client-card')).toContainText('New · No plan sent');

  await nav(p, 'Home').click();
  await card.getByRole('button', { name: 'Send plan', exact: true }).click();
  await expect(p.getByRole('tab', { name: 'Plan', exact: true })).toHaveAttribute('aria-selected', 'true');

  // Once training and nutrition are set, the client leaves the queue.
  await p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('avalen.workspace.v1'));
    const from = d.clients[0], to = d.clients.find((c) => c.name === 'Omar Hassan');
    to.program = structuredClone(from.program); to.nutrition = structuredClone(from.nutrition);
    localStorage.setItem('avalen.workspace.v1', JSON.stringify(d));
  });
  await p.reload();
  await nav(p, 'Home').click();
  // Still a new member (welcome not sent yet), but the plan step is done and the badge is gone.
  const after = p.getByRole('region', { name: 'New members' }).getByRole('article', { name: 'Omar Hassan' });
  await expect(after).toBeVisible();
  await expect(after).not.toContainText('New · No plan sent');
  await expect(after.getByRole('button', { name: 'Send plan · Done', exact: true })).toBeVisible();
});
