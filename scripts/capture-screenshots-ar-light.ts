import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const PORT = 3098;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const OUT_DIR = path.join(process.cwd(), "docs", "screenshots", "system-ar-light");

const ROUTES: Array<{ file: string; url: string; waitMs?: number }> = [
  { file: "02-dashboard.png", url: "/dashboard", waitMs: 1800 },
  { file: "03-operations.png", url: "/dashboard/operations", waitMs: 1500 },
  { file: "05-live-jobs.png", url: "/dashboard/live-jobs", waitMs: 1500 },
  { file: "06-wires.png", url: "/dashboard/wires", waitMs: 1500 },
  { file: "07-stones.png", url: "/dashboard/stones", waitMs: 1500 },
  { file: "08-operators.png", url: "/dashboard/operators", waitMs: 1500 },
  { file: "09-machine-health.png", url: "/dashboard/machine-health", waitMs: 1600 },
  { file: "10-energy.png", url: "/dashboard/energy", waitMs: 1500 },
  { file: "11-downtime.png", url: "/dashboard/downtime", waitMs: 1600 },
  { file: "12-costing.png", url: "/dashboard/costing", waitMs: 1500 },
  { file: "13-orders.png", url: "/dashboard/orders", waitMs: 1500 },
  { file: "14-inventory.png", url: "/dashboard/inventory", waitMs: 1500 },
  { file: "15-maintenance.png", url: "/dashboard/maintenance", waitMs: 1500 },
  { file: "16-upload.png", url: "/dashboard/upload", waitMs: 1400 },
  { file: "17-import-history.png", url: "/dashboard/import-history", waitMs: 1500 },
  { file: "18-data-quality.png", url: "/dashboard/data-quality", waitMs: 1500 },
  { file: "19-audit-log.png", url: "/dashboard/audit-log", waitMs: 1500 },
  { file: "20-users.png", url: "/dashboard/users", waitMs: 1500 },
  { file: "21-settings.png", url: "/dashboard/settings", waitMs: 1500 },
  { file: "22-grooves.png", url: "/dashboard/grooves", waitMs: 1600 },
  { file: "23-operator-log.png", url: "/dashboard/operator-log", waitMs: 1500 },
  { file: "24-ai-agent.png", url: "/dashboard/ai-agent", waitMs: 1800 },
  { file: "25-reports.png", url: "/dashboard/reports", waitMs: 1500 },
  { file: "26-kpi-scorecard.png", url: "/dashboard/kpi-scorecard", waitMs: 1600 },
  { file: "27-benchmarking.png", url: "/dashboard/benchmarking", waitMs: 1600 },
  { file: "28-wallboard.png", url: "/dashboard/wallboard", waitMs: 1600 },
  { file: "29-optimization.png", url: "/dashboard/optimization", waitMs: 1600 },
  { file: "30-block-yard.png", url: "/dashboard/block-yard", waitMs: 1500 },
];

async function waitForServer(url: string, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log(`Starting Next.js production server on ${BASE_URL}...`);
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const server = spawn(process.execPath, [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: process.cwd(),
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NODE_ENV: "production" },
  });

  server.stdout?.on("data", (d) => {
    const msg = String(d).trim();
    if (msg) console.log("[next]", msg);
  });
  server.stderr?.on("data", (d) => {
    const msg = String(d).trim();
    if (msg) console.error("[next]", msg);
  });

  try {
    await waitForServer(`${BASE_URL}/login`);
    console.log("Server ready! Launching browser in Arabic + Light Mode...");

    let browser;
    for (const opts of [{ headless: true, channel: "chrome" as const }, { headless: true, channel: "msedge" as const }, { headless: true }]) {
      try {
        browser = await chromium.launch(opts);
        console.log(`Launched browser with channel: ${opts.channel ?? "bundled"}`);
        break;
      } catch {
        // try next
      }
    }
    if (!browser) throw new Error("Could not launch Chrome, Edge, or Chromium");

    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      colorScheme: "light",
    });

    // Force Light Mode in localStorage before every page loads + Arabic locale cookie
    await context.addInitScript(() => {
      try {
        window.localStorage.setItem("wirecut:theme", "light");
      } catch {}
    });

    await context.addCookies([
      { name: "wirecut_locale", value: "ar", domain: "127.0.0.1", path: "/" },
    ]);

    const page = await context.newPage();

    // 1. Login page (Arabic + Light Mode)
    await page.goto(`${BASE_URL}/login`, { waitUntil: "networkidle", timeout: 30000 });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT_DIR, "01-login.png"), fullPage: false });
    console.log("Captured 01-login.png (AR Light)");

    // 2. Authenticate
    await page.fill("input[name='email']", "admin@marbelila.com");
    await page.fill("input[name='password']", "password123");
    await Promise.all([
      page.waitForURL("**/dashboard**", { timeout: 25000 }),
      page.click("button[type='submit']"),
    ]);
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(1200);
    console.log(`Authenticated in Arabic Light Mode! URL: ${page.url()}`);

    // 3. Capture all modules
    for (const r of ROUTES) {
      try {
        await page.goto(`${BASE_URL}${r.url}`, { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
        await page.waitForTimeout(r.waitMs ?? 1400);

        // On AI Agent page, select the Arabic conversation if present so screenshot shows rich Arabic AI analysis!
        if (r.url === "/dashboard/ai-agent") {
          const arThread = page.locator("button, div").filter({ hasText: /أكثر أسلاك|تآكلاً|ملخص/ }).first();
          if (await arThread.isVisible().catch(() => false)) {
            await arThread.click().catch(() => {});
            await page.waitForTimeout(1800);
          }
        }

        await page.screenshot({ path: path.join(OUT_DIR, r.file), fullPage: false });
        console.log(`Captured ${r.file} (AR Light)`);

        // Operation detail page right after Operations Registry
        if (r.url === "/dashboard/operations") {
          const detailLink = page.locator("a[href^='/dashboard/operations/']").first();
          if (await detailLink.isVisible().catch(() => false)) {
            const href = await detailLink.getAttribute("href");
            if (href) {
              await page.goto(`${BASE_URL}${href}`, { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
              await page.waitForTimeout(1800);
              await page.screenshot({ path: path.join(OUT_DIR, "04-operation-detail.png"), fullPage: false });
              console.log(`Captured 04-operation-detail.png (AR Light, ${href})`);
            }
          }
        }
      } catch (err) {
        console.error(`Failed capturing ${r.file}:`, err);
      }
    }

    await browser.close();
    console.log("All 30 Arabic Light Mode screenshots captured successfully!");
  } finally {
    server.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
