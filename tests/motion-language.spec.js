import { test, expect } from '@playwright/test';

// Phase 5 (motion language) and the coach's view of a client's contact details.
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('avalen.workspace.v1')));
async function demo(p) { await p.goto('/'); await p.getByRole('button', { name: 'Explore demo' }).click(); await expect(p.getByRole('heading', { name: /Make it count,/ })).toBeVisible(); }
const scale = (p) => p.locator('#main-content').evaluate((el) => getComputedStyle(el).transform);

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the page stays still behind a sheet, with or without Reduce motion', async ({ page: p }) => {
    await demo(p);
    await p.getByRole('button', { name: /Customize/ }).click();
    const sheet = p.getByRole('dialog');
    await expect(sheet).toBeVisible();
    await expect(p.locator('html')).toHaveAttribute('data-sheet', 'open');
    // December design: the page behind a sheet stays still (no scale-back), which avoids
    // redrawing the whole scrolling page on phones.
    expect(await scale(p)).toBe('none');
    // The floating Intelligence button is not part of the page that scales.
    await expect(p.locator('#main-content .assistant-fab')).toHaveCount(0);
    await sheet.getByRole('button', { name: 'Close dialog', exact: true }).click();
    await expect(sheet).toHaveCount(0);
    await expect(p.locator('html')).not.toHaveAttribute('data-sheet', 'open');
    await expect.poll(() => scale(p)).toBe('none');

    await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('avalen.workspace.v1')); d.settings.reducedMotion = true; localStorage.setItem('avalen.workspace.v1', JSON.stringify(d)); });
    await p.reload();
    await p.getByRole('button', { name: /Customize/ }).click();
    await expect(p.locator('html')).toHaveAttribute('data-sheet', 'open');
    expect(await scale(p)).toBe('none');
  });
});

test('Home shows the workout streak when it is two weeks or more', async ({ page: p }) => {
  await demo(p);
  const data = await state(p);
  const client = data.clients.find((c) => c.id === data.activeClientId) || data.clients[0];
  const monday = (d) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
  const weeks = new Set(data.sessions.filter((s) => s.clientId === client.id).map((s) => monday(s.date)));
  let start = monday(new Date().toISOString().slice(0, 10)), n = 0;
  if (!weeks.has(start)) { const x = new Date(`${start}T12:00:00`); x.setDate(x.getDate() - 7); start = x.toISOString().slice(0, 10); }
  while (weeks.has(start)) { n += 1; const x = new Date(`${start}T12:00:00`); x.setDate(x.getDate() - 7); start = x.toISOString().slice(0, 10); }
  const pill = p.locator('.streak-pill');
  if (n >= 2) { await expect(pill).toHaveText(`${n}WEEK STREAK`); await expect(pill).toHaveAttribute('aria-label', `${n} weeks in a row with a workout`); }
  else await expect(pill).toHaveCount(0);
});

test('liking a post pops the heart once it is saved', async ({ page: p }) => {
  await demo(p);
  await p.goto('/#/client/coach?tab=Feed');
  const like = p.getByRole('button', { name: 'Like post' }).first();
  const pressed = await like.getAttribute('aria-pressed');
  if (pressed === 'true') { await like.click(); await expect(like).toHaveAttribute('aria-pressed', 'false'); }
  await like.click();
  await expect(like).toHaveAttribute('aria-pressed', 'true');
  await expect(like).toHaveClass(/is-popped/);
  await expect(like).not.toHaveClass(/is-popped/, { timeout: 2000 });
});

test('the coach sees each client’s email and mobile number on their overview', async ({ page: p }) => {
  await demo(p);
  const client = (await state(p)).clients[0];
  // The client adds a mobile number to their profile.
  await p.goto('/#/client/you');
  await p.getByRole('button', { name: 'Edit profile', exact: true }).click();
  const profile = p.getByRole('dialog', { name: 'Your profile' });
  await profile.getByLabel('Mobile number', { exact: true }).fill('+20 100 123 4567');
  await profile.getByRole('button', { name: 'Save profile', exact: true }).click();
  await expect(profile).toHaveCount(0);
  expect((await state(p)).clients[0].phone).toBe('+20 100 123 4567');

  await p.getByLabel('Workspace role').selectOption('coach');
  await p.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Clients', exact: true }).click();
  await p.locator('.client-card').filter({ hasText: client.name }).click();
  const contact = p.getByRole('region', { name: 'Contact details' });
  await expect(contact.getByRole('link', { name: client.email })).toHaveAttribute('href', `mailto:${client.email}`);
  await expect(contact.getByRole('link', { name: '+20 100 123 4567' })).toHaveAttribute('href', 'tel:+201001234567');
});
