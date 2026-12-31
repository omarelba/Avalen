// Sign-up and sign-in backgrounds (December editorial design): each step shows a still
// equipment photo instead of film, so nothing plays or loads video before an account exists.
import { test, expect } from "@playwright/test";
import { fixture } from "./helpers/service.js";

test("the welcome leads into sign-up over a still photo that changes between steps", async ({ page }) => {
  const service = await fixture();
  try {
    await page.goto(`${service.base}/?connected=1`);
    await expect(page.getByRole("heading", { name: /Realize your/ })).toBeVisible();
    await expect(page.locator(".auth-video")).toHaveCount(0);
    await page.getByRole("button", { name: "Let’s go", exact: true }).click();
    const layer = page.locator(".auth-video-layer.is-active img");
    await expect(layer).toHaveAttribute("src", /\/editorial\/rack\.webp/);
    await expect(page.getByRole("img", { name: "Step 1 of 3" })).toBeVisible();
    await page.getByRole("button", { name: /I’m a coach/ }).click();
    await expect(layer).toHaveAttribute("src", /\/editorial\/iron\.webp/);
    await expect(page.getByRole("img", { name: "Step 2 of 2" })).toBeVisible();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(layer).toHaveAttribute("src", /\/editorial\/rack\.webp/);
    await expect(page.locator(".auth-video video")).toHaveCount(0);
  } finally {
    await service.close();
  }
});

test("with Reduce Motion the sign-in screen shows the still image and no film", async ({ browser }) => {
  const service = await fixture();
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  try {
    await page.goto(`${service.base}/?connected=1`);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible();
    await expect(page.locator(".auth-video-layer img")).toHaveAttribute("src", /\/editorial\/iron\.webp/);
    await expect(page.locator(".auth-video video")).toHaveCount(0);
  } finally {
    await context.close();
    await service.close();
  }
});
