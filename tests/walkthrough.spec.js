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
const tour = (page) => page.getByRole("dialog", { name: /Welcome to Avalen|Today’s workout|Your training week|Food and targets|Check-ins|Message your coach|Settings and more|New clients and plans|Programmes with videos|Check-in schedules|Client chats|Invite clients/ });

test("a new client gets a walkthrough that lights up each place, once", async ({ page }) => {
  service = await fixture();
  const { code } = await service.call("/api/coach-code", { account: service.coach });
  await service.call("/api/signup/client", { method: "POST", body: { phone: "+20 100 123 4567", name: "Maya Chen", email: "maya@test.app", password: "client-password-123", code } });
  await signIn(page, "maya@test.app", "client-password-123");

  const dialog = tour(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("STEP 1 OF 7");
  await expect(dialog.getByRole("heading", { name: "Welcome to Avalen" })).toBeVisible();
  const titles = [];
  for (let i = 0; i < 6; i++) {
    await dialog.getByRole("button", { name: "Next", exact: true }).click();
    titles.push(await dialog.locator("h2").innerText());
  }
  expect(titles).toEqual(["Today’s workout", "Your training week", "Food and targets", "Check-ins", "Message your coach", "Settings and more"]);
  // A step about the Chat tab puts the spotlight on it.
  await dialog.getByRole("button", { name: "Back", exact: true }).click();
  await expect(dialog.locator("h2")).toHaveText("Message your coach");
  const chatTab = await page.locator('.bottom-nav [data-nav="chat"]').boundingBox();
  // The spotlight glides to the Chat tab and surrounds it.
  await expect.poll(async () => { const hole = await page.locator(".walkthrough-hole").boundingBox(); return hole.x <= chatTab.x && hole.x + hole.width >= chatTab.x + chatTab.width && hole.y <= chatTab.y; }).toBe(true);
  await dialog.getByRole("button", { name: "Next", exact: true }).click();
  await dialog.getByRole("button", { name: "Get started", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  // Only the first time.
  await page.reload();
  await expect(page.getByRole("heading", { name: /Make it count,/ })).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(tour(page)).toHaveCount(0);
});

test("a new coach can skip the walkthrough and replay it from More", async ({ page }) => {
  service = await fixture();
  await service.call("/api/signup/coach", { method: "POST", body: { phone: "+20 100 123 4567", name: "Sara Coach", email: "sara@test.app", password: "coach-password-123" } });
  await signIn(page, "sara@test.app", "coach-password-123");
  const dialog = tour(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("STEP 1 OF 6");
  await dialog.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  // A coach with no clients yet sees the welcome screen, which has the replay too.
  await page.getByRole("button", { name: /Replay walkthrough/ }).click();
  await expect(tour(page)).toBeVisible();
  await expect(tour(page)).toContainText("STEP 1 OF 6");
  await page.keyboard.press("Escape");
  await expect(tour(page)).toHaveCount(0);
});

test("the demo doesn't start the tour by itself, can replay it, and Your coach no longer duplicates Chat", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Explore demo" }).click();
  await expect(page.getByRole("heading", { name: /Make it count,/ })).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(tour(page)).toHaveCount(0);
  await page.getByRole("button", { name: "More", exact: true }).first().click();
  await page.getByRole("button", { name: /Replay walkthrough/ }).click();
  await expect(tour(page)).toContainText("STEP 1 OF 7");
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.goto("/#/client/coach?tab=Overview");
  const tabs = page.getByRole("tablist").first().getByRole("tab");
  await expect(tabs).toHaveText(["Overview", "Check-in", "Feed"]);
  await page.goto("/#/client/plan");
  await expect(page.getByRole("tab", { name: "Form checks", exact: true })).toBeVisible();
});
