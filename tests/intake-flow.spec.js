import { test, expect } from '@playwright/test';

// The intake: a ruler for weight with units and tap-to-type, chips that reveal follow-ups,
// a summary on completion, and an intake card with a PDF in the coach chat.
async function freshIntake(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore demo', exact: true }).click();
  await page.getByRole('navigation', { name: 'Main navigation' }).waitFor();
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem('avalen.workspace.v1')); delete d.clients.find((c) => c.id === d.activeClientId).intake; localStorage.setItem('avalen.workspace.v1', JSON.stringify(d)); sessionStorage.setItem('avalen.intake.open', '1'); });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'What’s your main goal?' })).toBeVisible();
}
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('avalen.workspace.v1')));

test('weight takes a typed exact value, converts between kg and lb, and is stored in kg', async ({ page }) => {
  await freshIntake(page);
  await page.getByRole('button', { name: 'Lose fat', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled();
  await page.getByRole('button', { name: /Weight: not set\. Tap to type/ }).click();
  await page.getByRole('textbox', { name: 'Weight' }).fill('78,5'); // a comma is read as a decimal point
  await page.keyboard.press('Enter');
  await expect(page.locator('.ruler-value b')).toHaveText('78.5');
  await page.getByRole('button', { name: 'lb', exact: true }).click();
  await expect(page.locator('.ruler-value b')).toHaveText('173');
  await page.getByRole('button', { name: 'Continue' }).click();
  // Height: arrow keys move the ruler; age has a stepper.
  const height = page.getByRole('slider', { name: 'Height' });
  await height.focus(); await height.press('ArrowRight');
  await page.getByRole('button', { name: 'Older' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Just starting', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await page.getByRole('radio', { name: '3', exact: true }).click();
  await page.getByRole('radio', { name: '45 min', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  // Equipment appears only for a home or minimal setup.
  await page.getByRole('button', { name: 'Full gym', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dumbbells' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Home gym', exact: true }).click();
  await page.getByRole('button', { name: 'Dumbbells' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  // The note opens only when there's something to explain.
  await page.getByRole('button', { name: 'None', exact: true }).click();
  await page.getByRole('radio', { name: 'No', exact: true }).click();
  await expect(page.getByLabel('Tell your coach more')).toHaveCount(0);
  await page.getByRole('button', { name: 'Shoulder', exact: true }).click();
  await expect(page.getByRole('button', { name: 'None', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByLabel('Tell your coach more')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'High protein' }).click();
  await page.getByRole('button', { name: 'Send to Alex' }).click();
  await expect(page.getByRole('heading', { name: 'Sent to Alex.' })).toBeVisible();
  await expect(page.locator('.intake-summary-pill')).toHaveText('Lose fat · 173 lb · 3 days/wk · Home gym');

  const saved = await state(page);
  const answers = saved.clients.find((c) => c.id === saved.activeClientId).intake.answers;
  expect(answers).toMatchObject({ goal: 'Lose fat', weightKg: 78.5, weightUnit: 'lb', age: 31, equipment: ['Dumbbells'], injuries: ['Shoulder'], health: 'No', food: ['High protein'] });
  expect(answers.heightCm).toBeGreaterThan(120);

  // The PDF opens as a preview with share and save.
  await page.locator('.pdf-pill').click();
  await expect(page.getByRole('dialog', { name: /Client_Intake_Jordan_Williams\.pdf/ }).locator('.pdf-pages img')).toHaveCount(1);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save PDF' }).click()]);
  expect(download.suggestedFilename()).toBe('Client_Intake_Jordan_Williams.pdf');
});

test('the coach sees the intake as a card in the conversation, with its PDF', async ({ page }) => {
  await freshIntake(page);
  await page.getByRole('button', { name: 'Get stronger', exact: true }).click();
  await page.getByRole('button', { name: 'Prefer not to say' }).click();
  await page.getByRole('button', { name: 'Prefer not to say' }).click();
  await page.getByRole('button', { name: '3+ years', exact: true }).click();
  await page.getByRole('radio', { name: '5', exact: true }).click();
  await page.getByRole('radio', { name: '60 min', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Both', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Knee', exact: true }).click();
  await page.getByRole('radio', { name: 'Yes', exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Send to Alex' }).click();
  await page.getByRole('button', { name: /Let.s go/ }).click();
  await page.getByLabel('Workspace role').selectOption('coach');
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Chats', exact: true }).click();
  await page.getByRole('button').filter({ hasText: 'My intake is in.' }).first().click();
  await expect(page.locator('.intake-message').last()).toContainText('Get stronger');
  await expect(page.locator('.intake-message').last()).toContainText('Health answer to review');
  await expect(page.locator('.intake-message').last().locator('.pdf-pill')).toHaveText('Client_Intake_Jordan_Williams.pdf');
});
