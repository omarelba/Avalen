import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { cacheControl } from "../server/http-utils.js";
import { fixture } from "./helpers/service.js";

test("hashed build files are kept for a year; the page and manifest are checked each visit", () => {
  assert.equal(cacheControl("/assets/coach-Bg1-5xYW.js"), "public, max-age=31536000, immutable");
  assert.equal(cacheControl("/index.html"), "no-cache");
  assert.equal(cacheControl("/manifest.webmanifest"), "no-cache");
  assert.equal(cacheControl("/privacy.html"), "no-cache");
  assert.equal(cacheControl("/icons/icon-192.png"), "public, max-age=86400");
});

test("the server sends those headers, and API answers are never cached", async () => {
  const f = await fixture();
  try {
    const page = await fetch(`${f.base}/`);
    assert.equal(page.status, 200);
    assert.equal(page.headers.get("cache-control"), "no-cache");
    const asset = readdirSync("dist/assets").find((name) => name.endsWith(".js"));
    const file = await fetch(`${f.base}/assets/${asset}`);
    assert.equal(file.status, 200);
    assert.equal(file.headers.get("cache-control"), "public, max-age=31536000, immutable");
    const manifest = await fetch(`${f.base}/manifest.webmanifest`);
    assert.equal(manifest.headers.get("content-type"), "application/manifest+json");
    const api = await fetch(`${f.base}/api/status`);
    assert.equal(api.headers.get("cache-control"), "no-store");
  } finally {
    await f.close();
  }
});
