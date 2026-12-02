import { test, expect } from '@playwright/test';

// After finishing a workout, the result screen closes and every tab scrolls straight
// away. Overlapping sheets (workout → review → result) used to restore a stale
// "overflow: hidden" on the page after the last one closed, freezing scrolling.
const nav = (page, name) => page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name, exact: true });

test('every tab scrolls immediately after finishing a workout and closing the result', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await nav(page, 'Train').click();
  await page.getByRole('button', { name: /Start Workout|Resume workout|Do it today/ }).first().click();
  await page.getByRole('button', { name: /^Log set 1$/ }).click();
  await page.getByRole('button', { name: 'Skip rest' }).click();
  await page.getByRole('button', { name: 'Finish session early' }).click();
  await page.getByRole('button', { name: 'Finish & see results' }).click();
  await expect(page.getByRole('heading', { name: 'You put in the work.' })).toBeVisible();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
  // Nothing invisible is left covering the screen.
  expect(await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => { const s = getComputedStyle(e); return s.position === 'fixed' && s.pointerEvents !== 'none' && e.getBoundingClientRect().height > innerHeight * .7; }).length)).toBe(0);

  for (const tab of ['Home', 'Train', 'Nutrition', 'Progress', 'More']) {
    await nav(page, tab).click();
    await page.mouse.move(195, 400);
    await page.mouse.wheel(0, 600);
    await expect.poll(() => page.evaluate(() => scrollY), { message: `${tab} scrolls` }).toBeGreaterThan(0);
    await page.evaluate(() => scrollTo(0, 0));
  }
});

test('closing a sheet opened from inside another leaves the page scrollable', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await nav(page, 'Train').click();
  await page.getByRole('button', { name: /Start Workout|Resume workout|Do it today/ }).first().click();
  await page.getByRole('button', { name: /Your workout/ }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(2);
  await page.keyboard.press('Escape');
  if (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
});
