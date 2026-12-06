import { test, expect } from "@playwright/test";

test.describe("Shop-Floor PWA & Offline Shell", () => {
  test("serves valid PWA manifest, service worker, and iOS/Android icons", async ({
    request,
  }) => {
    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.display).toBe("standalone");
    expect(manifest.short_name).toBe("WireCut OS");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);
    expect(swRes.headers()["cache-control"]).toContain("no-cache");

    const appleIconRes = await request.get("/icons/apple-touch-icon.png");
    expect(appleIconRes.status()).toBe(200);
    expect(appleIconRes.headers()["content-type"]).toContain("image/png");
  });

  test("renders /offline fallback page cleanly with shop-floor links", async ({
    page,
  }) => {
    await page.goto("/offline");
    await expect(page.locator("h1")).toBeVisible();
    await expect(
      page.locator('a[href="/dashboard/operator-log"]')
    ).toBeVisible();
    await expect(page.locator('a[href="/dashboard/downtime"]')).toBeVisible();
    await expect(
      page.locator('a[href="/dashboard/groove-sheet"]')
    ).toBeVisible();
  });
});
