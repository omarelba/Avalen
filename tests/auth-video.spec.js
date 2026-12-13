// Sign-up and sign-in over film (UX overhaul Phase 4): the film is muted, inline and
// looping; changing step keeps it playing; Reduce Motion shows the still instead.
import { test, expect } from "@playwright/test";
import { fixture } from "./helpers/service.js";

test("the welcome leads into the film; each clip keeps its own player and cross-fades between steps", async ({ page }) => {
  const service = await fixture();
  try {
    await page.goto(`${service.base}/?connected=1`);
    await expect(page.getByRole("heading", { name: /Realize your/ })).toBeVisible();
    await expect(page.locator(".auth-video")).toHaveCount(0);
    await page.getByRole("button", { name: "Let’s go", exact: true }).click();
    const ropes = page.locator(".auth-video-layer.is-active video");
    await expect(ropes).toHaveAttribute("src", /welcome-ropes/);
    await expect(page.locator(".auth-video-layer.is-active img")).toHaveAttribute("src", /welcome-ropes-poster/);
    const state = await ropes.evaluate((v) => ({ muted: v.muted, loop: v.loop, inline: v.playsInline }));
    expect(state).toEqual({ muted: true, loop: true, inline: true });
    await expect(page.getByRole("img", { name: "Step 1 of 3" })).toBeVisible();

    await page.getByRole("button", { name: /I’m a coach/ }).click();
    await expect(page.locator(".auth-video-layer.is-active video")).toHaveAttribute("src", /auth-dumbbells/);
    // The first clip is still there (faded out, paused), so going back resumes it.
    await expect(page.locator(".auth-video-layer video")).toHaveCount(2);
    await expect(page.getByRole("img", { name: "Step 2 of 2" })).toBeVisible();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.locator(".auth-video-layer.is-active video")).toHaveAttribute("src", /welcome-ropes/);
    await expect(page.locator(".auth-video-layer video")).toHaveCount(2);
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
    await expect(page.locator(".auth-video-layer img")).toHaveAttribute("src", /auth-dumbbells-poster/);
    await expect(page.locator(".auth-video video")).toHaveCount(0);
  } finally {
    await context.close();
    await service.close();
  }
});
