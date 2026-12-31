import { test, expect } from '@playwright/test';

// Master brief, Phase 1 gate: the frequent tasks are one deliberate tap from where they start,
// the assistant never floats over content, an empty diary has one way in, and programme
// assignment keeps two clients with the same name apart by id.
const nav = (page, name) => page.locator('nav.bottom-nav').getByRole('button', { name, exact: true });
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('avalen.workspace.v1')));
async function demo(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await expect(nav(page, 'Home')).toBeVisible();
}
async function patch(page, fn, arg) {
  await page.evaluate(([source, arg]) => {
    const d = JSON.parse(localStorage.getItem('avalen.workspace.v1'));
    new Function('d', 'arg', source)(d, arg);
    localStorage.setItem('avalen.workspace.v1', JSON.stringify(d));
  }, [fn, arg]);
  await page.reload();
  await expect(page.locator('nav.bottom-nav')).toBeAttached();
}

test.describe('one tap from the starting state', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('Home: today’s session starts in one tap, its button fully visible above the tab bar', async ({ page }) => {
    await demo(page);
    const start = page.getByRole('button', { name: 'Start Workout' });
    const box = await start.boundingBox(), bar = await page.locator('nav.bottom-nav').boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    expect(box.height).toBeGreaterThanOrEqual(48); // a comfortable touch target (44 pt minimum)
    await start.click();
    await expect(page.getByRole('button', { name: /^Log set 1$/ })).toBeVisible();
    // An unchanged, valid set is one tap.
    await page.getByRole('button', { name: /^Log set 1$/ }).click();
    await expect(page.getByRole('button', { name: /^Log set 2$/ })).toBeVisible();
    expect((await state(page)).drafts[(await state(page)).clients[0].id].sets).toHaveLength(1);
  });

  test('Home with a paused workout: Resume is one tap', async ({ page }) => {
    await demo(page);
    await page.getByRole('button', { name: 'Start Workout' }).click();
    await page.getByRole('button', { name: 'Close dialog' }).first().click().catch(async () => { await page.keyboard.press('Escape'); });
    await expect(page.locator('.workout-modal')).toHaveCount(0);
    await page.getByRole('button', { name: /Resume/ }).first().click();
    await expect(page.locator('.workout-modal')).toBeVisible();
  });

  test('Nutrition: an empty diary has one Log food button that opens food entry in one tap', async ({ page }) => {
    await demo(page);
    await patch(page, 'const c = d.clients[0].id; d.foodLogs = d.foodLogs.filter(f => f.clientId !== c);');
    await nav(page, 'Nutrition').click();
    await expect(page.getByRole('button', { name: 'Log your first meal' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add food', exact: true })).toHaveCount(0);
    await expect(page.locator('#main-content').getByRole('button', { name: 'Log food', exact: true })).toHaveCount(1);
    await page.locator('#main-content').getByRole('button', { name: 'Log food', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Add food' })).toBeVisible();
  });

  test('Chat: the coach conversation is one tap from the tab bar', async ({ page }) => {
    await demo(page);
    await nav(page, 'Chat').click();
    await expect(page.locator('.chat-screen')).toBeVisible();
  });

  test('Coach Home: Start review is the one filled action and opens review in one tap', async ({ page }) => {
    await demo(page);
    await page.getByLabel('Workspace role').selectOption('coach');
    await expect(page.locator('.review-start')).toBeVisible();
    // The queue below keeps its actions secondary, so they don't compete with Start review.
    await expect(page.locator('.review-queue .button-row > .primary:not(.secondary)')).toHaveCount(0);
    await page.locator('.review-start').click();
    await expect(page.locator('.review-mode')).toBeVisible();
  });
});

test('the assistant opens from the header and nothing floats over the page while it scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await demo(page);
  const trigger = page.locator('.app-header').getByRole('button', { name: 'Ask Avalen' });
  await expect(trigger).toBeVisible();
  await expect(page.locator('.assistant-fab')).toHaveCount(0);
  for (const y of [300, 700, 1200]) {
    await page.evaluate((y) => scrollTo(0, y), y);
    const hit = await page.evaluate(() => { const el = document.elementFromPoint(innerWidth - 40, innerHeight - 150); return el?.closest('.assistant-trigger, .assistant-layer') ? 'assistant' : 'page'; });
    expect(hit).toBe('page');
  }
  await page.evaluate(() => scrollTo(0, 0));
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Avalen assistant' });
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Ask Avalen a question' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('assigning a programme to one of two clients with the same name changes only the chosen id', async ({ page }) => {
  await demo(page);
  await patch(page, `
    const twin = structuredClone(d.clients[0]);
    twin.id = 'twin-client'; twin.email = 'second.jordan@example.test';
    d.clients[0].email = 'first.jordan@example.test';
    d.clients.push(twin);
    d.templates = [{ ...structuredClone(d.clients[0].program), id: 'tpl-test', name: 'Test block' }];
  `);
  await page.getByLabel('Workspace role').selectOption('coach');
  await page.goto('/#/coach/programs');
  await page.getByRole('button', { name: 'Assign', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Assign program', exact: true });
  const before = await state(page);
  const firstPlan = JSON.stringify(before.clients.find(c => c.id === before.clients[0].id).program);
  const search = dialog.getByRole('searchbox', { name: 'Search clients' });
  if (await search.count()) await search.fill('Jordan');
  const twins = dialog.locator('.client-picker-row').filter({ hasText: 'Jordan Williams' });
  await expect(twins).toHaveCount(2);
  await expect(twins.nth(0)).toContainText('first.jordan@example.test');
  await expect(twins.nth(1)).toContainText('second.jordan@example.test');
  await twins.nth(1).click();
  expect(await dialog.locator('input[type=radio]:checked').getAttribute('value')).toBe('twin-client');
  await expect(dialog.locator('.assign-recipient')).toContainText('second.jordan@example.test');
  await dialog.getByRole('button', { name: 'Confirm assignment', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const after = await state(page);
  expect(JSON.stringify(after.clients.find(c => c.id === after.clients[0].id).program)).toBe(firstPlan);
  expect(JSON.stringify(after.clients.find(c => c.id === 'twin-client').program)).not.toBe(JSON.stringify(before.clients.find(c => c.id === 'twin-client').program));
  expect(after.clients.filter(c => c.name === 'Jordan Williams').map(c => c.id).sort()).toEqual([before.clients[0].id, 'twin-client'].sort());
});
