import { test, expect } from "@playwright/test";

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

  test("renders login / first-admin bootstrap form cleanly", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.locator("input[name='email']")).toBeVisible();
    await expect(page.locator("input[name='password']")).toBeVisible();
  });
});

