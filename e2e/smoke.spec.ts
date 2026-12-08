import { test, expect } from "@playwright/test";

const E2E_EMAIL = process.env.E2E_USER_EMAIL;
const E2E_PASSWORD = process.env.E2E_USER_PASSWORD;

test.describe("WireCut OS Production Smoke Suite", () => {
  test("unauthenticated request to /dashboard redirects to /login with security headers", async ({
    page,
  }) => {
    const response = await page.goto("/dashboard");
    expect(page.url()).toContain("/login");
    expect(response?.headers()["x-frame-options"]).toBe("DENY");
    expect(response?.headers()["x-content-type-options"]).toBe("nosniff");
    await expect(page.locator("h1")).toContainText("WireCut OS");
  });

  test("unauthenticated /api/* request returns 401 JSON instead of /login HTML redirect", async ({
    request,
  }) => {
    const res = await request.get("/api/export?dataset=operations", {
      maxRedirects: 0,
    });
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.error).toBeTruthy();
  });

  test("live telemetry endpoint accepts Bearer auth path without middleware redirect", async ({
    request,
  }) => {
    const res = await request.post("/api/telemetry/live", {
      maxRedirects: 0,
      headers: {
        Authorization: "Bearer invalid-test-key",
        "Content-Type": "application/json",
      },
      data: { machine_code: "MWS-01", samples: [] },
    });
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.error).toContain("bearer");
  });

  test("renders login / first-admin bootstrap form cleanly", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.locator("input[name='email']")).toBeVisible();
    await expect(page.locator("input[name='password']")).toBeVisible();
  });
});

test.describe("Authenticated Critical Paths", () => {
  test.skip(
    !E2E_EMAIL || !E2E_PASSWORD,
    "Set E2E_USER_EMAIL and E2E_USER_PASSWORD to run authenticated E2E flows."
  );

  test("login -> upload page -> operations -> offline-sync -> CSV export", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.fill("input[name='email']", E2E_EMAIL!);
    await page.fill("input[name='password']", E2E_PASSWORD!);
    await page.click("button[type='submit']");
    await page.waitForURL("**/dashboard**", { timeout: 15_000 });

    // 1. Upload page reachable
    await page.goto("/dashboard/upload");
    await expect(page).toHaveURL(/\/dashboard\/upload/);

    // 2. Operations list reachable
    await page.goto("/dashboard/operations");
    await expect(page).toHaveURL(/\/dashboard\/operations/);

    // 3. Offline sync endpoint reachable & validates payload
    const syncRes = await page.request.post("/api/offline-sync", {
      data: { clientId: "", type: "invalid", payload: {} },
    });
    expect(syncRes.status()).toBe(400);

    // 4. CSV export returns text/csv
    const exportRes = await page.request.get("/api/export?dataset=operations");
    expect(exportRes.status()).toBe(200);
    expect(exportRes.headers()["content-type"]).toContain("text/csv");
  });
});
