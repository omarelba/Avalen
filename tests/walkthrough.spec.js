import { test, expect } from "@playwright/test";
import { fixture } from "./helpers/service.js";

// Phase 6: the first-open walkthrough for new clients and coaches, Skip, replay from More,
// and the simpler "Your coach" screen (messages live in the Chat tab).
test.use({ viewport: { width: 390, height: 844 } });
// Automated browsers don't get the walkthrough on their own; behave like a person here.
test.beforeEach(async ({ page }) => { await page.addInitScript(() => Object.defineProperty(navigator, "webdriver", { get: () => false })); });

let service;
test.afterEach(async () => { await service?.close(); service = null; });
async function signIn(page, email, password) {
  await page.goto(`${service.base}/?connected=1`);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Account", exact: true })).toBeVisible();
  await page.evaluate(() => { sessionStorage.setItem("avalen.editorial.splash", "seen"); sessionStorage.removeItem("avalen.intake.open"); });
  await page.reload();
}
const tour = (page) => page.locator('dialog.walkthrough[open]');
const tap = (dlg, name) => dlg.getByRole("button", { name, exact: true }).click();

test("a new client gets a walkthrough that lights up each place, once", async ({ page }) => {
  service = await fixture();
  const { code } = await service.call("/api/coach-code", { account: service.coach });
  await service.call("/api/signup/client", { method: "POST", body: { phone: "+20 100 123 4567", name: "Maya Chen", email: "maya@test.app", password: "client-password-123", code } });
  await signIn(page, "maya@test.app", "client-password-123");

  const dialog = tour(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('progressbar')).toHaveAttribute('aria-valuemax','4');
  await expect(dialog.locator('h2')).toHaveText('Log your first set');
  await tap(dialog, 'Increase Weight (kg)');
  await expect(dialog).toContainText('62.5');
  await tap(dialog, 'Log practice set');
  await expect(dialog).toContainText('Set logged');
  await tap(dialog, 'Continue');
  await tap(dialog, 'Add sample meal');
  await expect(dialog).toContainText('1680');
  await tap(dialog, 'Continue');
  await tap(dialog, 'In 2 days');
  await expect(dialog.getByText('Ready', {exact:true})).toHaveCount(3);
  await tap(dialog, 'Back');
  await expect(dialog).toContainText('1680');
  await tap(dialog, 'Continue');
  await expect(dialog.getByRole('button',{name:'In 2 days'})).toHaveAttribute('aria-pressed','true');
  await tap(dialog, 'Continue');
  await tap(dialog, 'Great');
  await tap(dialog, 'Go to Home');
  await expect(dialog).toHaveCount(0);
  // Only the first time.
  await page.reload();
  await expect(page.locator("main")).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(tour(page)).toHaveCount(0);
});

test("a new coach can skip the walkthrough and replay it from More", async ({ page }) => {
  service = await fixture();
  await service.call("/api/signup/coach", { method: "POST", body: { phone: "+20 100 123 4567", name: "Sara Coach", email: "sara@test.app", password: "coach-password-123" } });
  await signIn(page, "sara@test.app", "coach-password-123");
  const dialog = tour(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("h2")).toHaveText("Invite your first client");
  await dialog.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  // A coach with no clients yet sees the welcome screen, which has the replay too.
  await page.getByRole("button", { name: /Replay walkthrough/ }).click();
  await expect(tour(page)).toBeVisible();
  await tap(dialog, 'Preview a client joining');
  await tap(dialog, 'Continue');
  await tap(dialog, 'Upper / lower');
  await tap(dialog, 'Continue');
  await tap(dialog, 'Monthly');
  await tap(dialog, 'Continue');
  await tap(dialog, 'View monthly update');
  await expect(dialog).toContainText('4 sessions · Energy 4/5');
  await page.keyboard.press("Escape");
  await expect(tour(page)).toHaveCount(0);
});

test("the demo starts the tour, supports replay and keeps the coach tabs", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Explore demo" }).click();
  await expect(tour(page)).toBeVisible();
  await tap(tour(page), "Skip");
  await expect(tour(page)).toHaveCount(0);
  await page.getByRole("button", { name: "More", exact: true }).first().click();
  await page.getByRole("button", { name: /Replay walkthrough/ }).click();
  await expect(tour(page).locator("h2")).toHaveText("Log your first set");
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.goto("/#/client/coach?tab=Overview");
  const tabs = page.getByRole("tablist").first().getByRole("tab");
  await expect(tabs).toHaveText(["Overview", "Check-in", "Feed"]);
  await page.goto("/#/client/plan");
  await expect(page.getByRole("tab", { name: "Form checks", exact: true })).toBeVisible();
});
