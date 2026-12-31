import { test, expect } from '@playwright/test';

// Phase 3: press-and-hold reordering on Home, the milestones card and locker, and the
// 100-workout celebration.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('avalen.workspace.v1')));
async function demo(p) { await p.goto('/'); await p.getByRole('button', { name: 'Explore demo' }).click(); await expect(p.getByRole('heading', { name: /Make it count,/ })).toBeVisible(); }
const order = (p) => p.locator('.editorial-home .home-module').evaluateAll((els) => els.filter((el) => [...el.children].some((c) => c.getBoundingClientRect().height)).map((el) => el.dataset.widget));

// A touch on the first visible part of a Home card: hold for holdMs, then move by dy.
async function press(p, widget, holdMs, dy, steps = 12) {
  await p.locator(`.home-module[data-widget="${widget}"]`).evaluate(async (module, { holdMs, dy, steps }) => {
    const el = [...module.children].find((c) => c.getBoundingClientRect().height);
    el.scrollIntoView({ block: 'center' });
    await new Promise((r) => setTimeout(r, 50));
    const box = el.getBoundingClientRect(), x = box.left + 20, y = box.top + Math.min(40, box.height / 2);
    const target = document.elementFromPoint(x, y) || el;
    const fire = (type, cy) => { const t = new Touch({ identifier: 3, target, clientX: x, clientY: cy }); target.dispatchEvent(new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true, cancelable: true })); };
    fire('touchstart', y);
    await new Promise((r) => setTimeout(r, holdMs));
    for (let i = 1; i <= steps; i++) { fire('touchmove', y + (dy * i) / steps); await new Promise((r) => setTimeout(r, 16)); }
    fire('touchend', y + dy);
  }, { holdMs, dy, steps });
}

test('press and hold a Home card, drag it down, and the new order is saved', async ({ page: p }) => {
  await demo(p);
  const before = await order(p);
  expect(before.length).toBeGreaterThan(3);
  // The full-width session photo leads Home in the December design, so drag the next card.
  const [lead, first, second] = before;
  // Far enough that the lifted card's middle passes the next card's middle.
  const dy = await p.evaluate(([a, b]) => {
    const mid = (id) => { const rects = [...document.querySelector(`.home-module[data-widget="${id}"]`).children].map((c) => c.getBoundingClientRect()).filter((r) => r.height); return (Math.min(...rects.map((r) => r.top)) + Math.max(...rects.map((r) => r.bottom))) / 2; };
    return mid(b) - mid(a) + 24;
  }, [first, second]);
  await press(p, first, 450, dy, 20);
  await expect.poll(() => order(p)).toEqual([lead, second, first, ...before.slice(3)]);
  await expect.poll(async () => { const saved = (await state(p)).clients[0].homeLayout?.order || []; return saved.indexOf(second) < saved.indexOf(first); }).toBe(true);
  // It survives a reload.
  await p.reload();
  await expect.poll(() => order(p)).toEqual([lead, second, first, ...before.slice(3)]);
});

test('a quick tap or a scroll does not reorder Home', async ({ page: p }) => {
  await demo(p);
  const before = await order(p);
  await press(p, before[1], 60, 0, 1); // a tap
  await press(p, before[1], 40, 260); // a scroll that starts before the hold completes
  await p.waitForTimeout(300);
  expect(await order(p)).toEqual(before);
  expect((await state(p)).clients[0].homeLayout).toBeUndefined();
});

test('the milestones card opens the locker with earned and locked milestones', async ({ page: p }) => {
  await demo(p);
  const data = await state(p), clientId = (data.clients.find((c) => c.id === data.activeClientId) || data.clients[0]).id;
  const sessions = data.sessions.filter((s) => s.clientId === clientId).length;
  const card = p.getByRole('button', { name: /^Milestones: \d+ of \d+ earned/ });
  await card.scrollIntoViewIfNeeded();
  await card.click();
  const locker = p.getByRole('region', { name: 'Milestones locker' });
  await expect(locker).toBeVisible();
  await expect(p.getByRole('tab', { name: 'Milestones', exact: true })).toHaveAttribute('aria-selected', 'true');
  const tile = (label) => locker.locator('.milestone-tile').filter({ hasText: label });
  await expect(tile('1st workout')).toHaveClass(/is-earned/);
  await expect(tile('1st workout')).toContainText(/Earned /);
  if (sessions >= 10) await expect(tile('10 workouts')).toHaveClass(/is-earned/);
  await expect(tile('500 workouts')).toHaveClass(/is-locked/);
  await expect(tile('500 workouts').getByRole('progressbar')).toHaveAttribute('aria-valuenow', String(Math.round(Math.min(1, sessions / 500) * 100)));
  await expect(tile('100 workouts')).toHaveClass(/is-mega/);
});

test('release builds have no QA button in the Milestones locker', async ({ page: p }) => {
  await demo(p);
  await p.goto('/#/client/progress?tab=Milestones');
  await expect(p.getByRole('region', { name: 'Milestones locker' })).toBeVisible();
  await expect(p.getByRole('button', { name: 'Test 100-workout milestone', exact: true })).toHaveCount(0);
});

test('crossing 100 workouts celebrates once on this device', async ({ page: p }) => {
  await demo(p);
  await p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('avalen.workspace.v1'));
    const client = d.clients.find((c) => c.id === d.activeClientId) || d.clients[0];
    const have = d.sessions.filter((s) => s.clientId === client.id).length;
    for (let i = 0; i < 100 - have; i++) {
      const date = new Date(Date.UTC(2023, 0, 1 + i)).toISOString().slice(0, 10);
      d.sessions.push({ id: `seed-${i}`, clientId: client.id, date, title: 'Seeded', sets: [{ name: 'Squat', set: 1, weight: 60, reps: 5 }] });
    }
    localStorage.setItem('avalen.workspace.v1', JSON.stringify(d));
  });
  await p.reload();
  const moment = p.getByRole('dialog', { name: '100 workouts.' });
  await expect(moment).toBeVisible();
  await expect(moment.locator('.trophy')).toBeVisible();
  await expect(moment.getByRole('button', { name: 'Share milestone', exact: true })).toBeVisible();
  // The confetti never blocks touches.
  expect(await p.locator('.confetti-burst').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');
  await moment.getByRole('button', { name: 'Close', exact: true }).click();
  await p.reload();
  await expect(p.getByRole('heading', { name: /Make it count,/ })).toBeVisible();
  await p.waitForTimeout(500);
  await expect(moment).toHaveCount(0);
  await p.goto('/#/client/progress?tab=Milestones');
  await expect(p.locator('.milestone-tile.is-mega')).toHaveClass(/is-earned/);
});
